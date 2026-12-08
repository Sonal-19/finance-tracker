import type { InfiniteData } from "@tanstack/react-query";
import type { ReceiptScan } from "$/lib/services/receipt-service";
import type { Quad } from "$/lib/utils/crop";
import {
  type Box,
  normalizeWord,
  type ReceiptFields,
  readReceipt,
  receiptNote,
} from "$/lib/utils/receipt";
import {
  type Guess,
  guessAccount,
  guessCategoryByWords,
} from "$/lib/utils/receipt-guess";
import {
  type AiStatus,
  FtReceiptAI,
  FtReceipts,
  type OcrResult,
  type ReceiptImage,
} from "../../modules/ft-native";
import { removeAndroidPhoto, uploadAndroid } from "./android-photos";
import { APP_HEADERS, api, call } from "./api";
import { queryClient } from "./cache";
import { API_URL } from "./config";
import { useDraftStore } from "./drafts";
import { useOutbox } from "./outbox";
import { ANDROID } from "./platform";
import { currentToken } from "./session";

/**
 * Receipt reading on the phone, no server: VisionKit camera / photo picker
 * → Vision OCR (`modules/ft-native`, ReceiptKit.swift) → the same parser the
 * API runs on Document AI's words (`$/lib/utils/receipt`) → the same
 * category / payment-method guesses (`$/lib/utils/receipt-guess`) → then,
 * where on-device AI is on, the model reads the text once
 * more and its answers are kept only when the words back them up.
 * Works offline and without an account.
 */

export type Word = { t: string; b: Box };

type Category = { id: number; name: string; type: "credit" | "debit" };
type Account = { id: number; name: string; type: string; status: string };

export type Scan = {
  image: ReceiptImage;
  engine: OcrResult["engine"];
  words: Word[];
  fields: ReceiptFields;
  note: string;
  category: Guess | null;
  account: Guess | null;
  ms: number;
};

/** What the AI changed (and the words it points at). */
export type AiPatch = {
  amount?: { value: number; words: number[] };
  merchant?: { value: string; words: number[] };
  date?: { value: string; words: number[] };
  category?: Guess;
  note?: string;
};

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const canScan = () => !!FtReceipts;
export const canUseCamera = () => FtReceipts?.canScanDocuments() ?? false;

/**
 * Android has no on-device model: "AI" there is the API's reader
 * (`POST /api/receipts/scan`, Google Document AI + the same parser), for
 * signed-in users while the server offers it. Guests and offline scans still
 * get the on-device reading (ML Kit + the shared parser).
 */
const SCAN_CONFIG = ["receipts", "config"] as const;
const serverAi = () =>
  !!currentToken() &&
  queryClient.getQueryData<{ available: boolean }>(SCAN_CONFIG)?.available ===
    true;

export const aiStatus = (): AiStatus =>
  ANDROID
    ? serverAi()
      ? "available"
      : "unsupported"
    : (FtReceiptAI?.aiStatus() ?? "unsupported");

/** "Same as your last bill from X", from transactions already on the phone. */
function lastFromShop(f: ReceiptFields, categories: Category[]): Guess | null {
  const shop = f.merchant?.value.trim().toLowerCase();
  if (!shop || shop.length < 3) return null;
  const pages = queryClient.getQueryData<
    InfiniteData<{
      items: {
        type: string;
        note: string | null;
        category: { id: number };
      }[];
    } | null>
  >(["transactions", "infinite"])?.pages;
  for (const page of pages ?? [])
    for (const t of page?.items ?? [])
      if (
        t.type === f.type &&
        t.note?.toLowerCase().startsWith(shop) &&
        categories.some((c) => c.id === t.category.id && c.type === f.type)
      )
        return {
          id: t.category.id,
          reason: `Same as your last bill from ${f.merchant!.value}`,
        };
  return null;
}

/** OCR + reading + guesses: everything the reveal needs, in ~1 s. */
export async function readOnDevice(
  image: ReceiptImage,
  categories: Category[],
  accounts: Account[],
): Promise<Scan> {
  if (!FtReceipts) throw new Error("Scanning needs the phone app");
  const started = Date.now();
  const ocr = await FtReceipts.recognizeText(image.uri);
  const fields = readReceipt(
    { width: ocr.width, height: ocr.height, words: ocr.words },
    ymd(new Date()),
  );
  const words = ocr.words.map((w) => ({ t: normalizeWord(w.text), b: w.box }));
  const text = words.map((w) => w.t).join(" ");
  return {
    image,
    engine: ocr.engine,
    words,
    fields,
    note: receiptNote(fields),
    category:
      lastFromShop(fields, categories) ??
      guessCategoryByWords(fields.type, text, categories),
    account: guessAccount(text, accounts),
    ms: Date.now() - started,
  };
}

/** The receipt's text line by line (rows of words, top to bottom). */
function linesOf(words: Word[]) {
  const sorted = words
    .map((w, i) => ({ ...w, i, cy: (w.b[1] + w.b[3]) / 2 }))
    .sort((a, b) => a.cy - b.cy);
  const rows: (typeof sorted)[] = [];
  for (const w of sorted) {
    const row = rows.at(-1);
    const h = w.b[3] - w.b[1];
    if (row && Math.abs(row[0]!.cy - w.cy) < h * 0.6) row.push(w);
    else rows.push([w]);
  }
  return rows.map((r) => r.sort((a, b) => a.b[0] - b.b[0]));
}

const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\d]+/gu, "");

/** The words that spell `value` on one line (for the highlight). */
function wordsFor(words: Word[], value: string): number[] {
  const want = squash(value);
  if (!want) return [];
  for (const row of linesOf(words)) {
    for (let start = 0; start < row.length; start++) {
      let acc = "";
      const ids: number[] = [];
      for (let k = start; k < row.length && acc.length < want.length; k++) {
        acc += squash(row[k]!.t);
        ids.push(row[k]!.i);
        if (acc === want) return ids;
        if (!want.startsWith(acc)) break;
      }
    }
  }
  return [];
}

/** Paise from "1,234.50" / "₹ 678" (null when it isn't a plain amount). */
function paiseOf(s: string) {
  const m = s.replace(/[,\s₹]|rs\.?|inr/gi, "").match(/^\d+(?:\.\d{1,2})?$/);
  return m ? Math.round(Number(m[0]) * 100) : null;
}

/**
 * Asks the on-device AI, then keeps only what the receipt backs up: a
 * total that is one of the amounts on it, a shop name printed on it, a real
 * date (only when the parser found none), a category the user has.
 * Resolves to null without the model, on errors, or after `timeoutMs`.
 */
export async function refineWithAI(
  scan: Scan,
  categories: Category[],
  timeoutMs = 15_000,
  /** the photo as it is now (after an auto-crop); Android sends it */
  uri = scan.image.uri,
): Promise<AiPatch | null> {
  if (ANDROID) return readOnServer(scan, uri, timeoutMs);
  if (!FtReceiptAI || aiStatus() !== "available" || scan.words.length < 3)
    return null;
  const own = categories.filter((c) => c.type === scan.fields.type);
  const text = linesOf(scan.words)
    .map((r) => r.map((w) => w.t).join(" "))
    .join("\n");
  const ask = FtReceiptAI.aiReadReceipt(
    JSON.stringify({
      text,
      categories: own.map((c) => c.name),
      today: ymd(new Date()),
    }),
  );
  const timeout = new Promise<null>((r) =>
    setTimeout(() => r(null), timeoutMs),
  );
  let raw: string | null;
  try {
    raw = await Promise.race([ask, timeout]);
  } catch {
    return null;
  }
  if (!raw) return null;
  let ai: {
    merchant?: string;
    total?: string;
    date?: string;
    category?: string;
    items?: string[];
  };
  try {
    ai = JSON.parse(raw);
  } catch {
    return null;
  }

  const patch: AiPatch = {};
  const f = scan.fields;

  // Total: only an amount the parser also saw on the receipt, and only when
  // the parser wasn't sure: the small model is a tie-breaker, not a judge
  // (it once picked "TOT.DISTANCE: 112.0" over a printed ₹170.00).
  const total = ai.total ? paiseOf(ai.total) : null;
  if (total && total !== f.amount?.value && f.confidence !== "high") {
    const hit = f.candidates.find((c) => c.amount === total);
    if (hit) patch.amount = { value: hit.amount, words: hit.words };
  }

  // Shop: printed on the receipt, and not just a word or two of noise.
  const shop = ai.merchant?.trim();
  if (
    shop &&
    shop.length >= 3 &&
    squash(shop) !== squash(f.merchant?.value ?? "")
  ) {
    const ids = wordsFor(scan.words, shop);
    if (ids.length) patch.merchant = { value: shop, words: ids };
  }

  // Date: a real one, not in the future, only when the parser had none.
  if (!f.date && ai.date && /^\d{4}-\d{2}-\d{2}$/.test(ai.date)) {
    const d = new Date(`${ai.date}T12:00:00`);
    const age = (Date.now() - d.getTime()) / 86_400_000;
    if (!Number.isNaN(d.getTime()) && age > -1 && age < 730)
      patch.date = { value: ai.date, words: [] };
  }

  // Category: one of theirs, unless their own history already decided it.
  // Exact name first, then a loose match ("FOOD" → "Food & Dining").
  const said = ai.category?.trim().toLowerCase() ?? "";
  const cat = said
    ? (own.find((c) => c.name.toLowerCase() === said) ??
      own.find((c) => {
        const name = c.name.toLowerCase();
        return (
          name.startsWith(said) || said.startsWith(name.split(/[\s&/,]+/)[0]!)
        );
      }))
    : undefined;
  if (
    cat &&
    !scan.category?.reason.startsWith("Same as") &&
    cat.id !== scan.category?.id
  )
    patch.category = { id: cat.id, reason: "Suggested by AI" };

  // A note when the parser found no items.
  const items = (ai.items ?? []).map((s) => s.trim()).filter(Boolean);
  if (!f.items.length && items.length) {
    const name = patch.merchant?.value ?? f.merchant?.value;
    const list = items.slice(0, 4).join(", ");
    patch.note = name ? `${name} · ${list}` : list;
  } else if (patch.merchant) {
    patch.note = receiptNote({
      merchant: { value: patch.merchant.value, words: [] },
      items: f.items,
    });
  }
  return patch;
}

/**
 * Android's "AI": the API reads the photo (Document AI, sharper than the
 * phone's OCR on faded thermal paper) and its answers correct the phone's,
 * keeping the user's own history ("Same as your last bill…") where the
 * phone already found it. Null when offline, refused or slow.
 */
async function readOnServer(
  scan: Scan,
  uri: string,
  timeoutMs: number,
): Promise<AiPatch | null> {
  const token = currentToken();
  if (!token || !serverAi()) return null;
  const ask = uploadAndroid(
    `${API_URL}/api/receipts/scan`,
    { ...APP_HEADERS, authorization: `Bearer ${token}` },
    {},
    uri,
    "image/jpeg",
  );
  const timeout = new Promise<null>((r) =>
    setTimeout(() => r(null), timeoutMs + 10_000),
  );
  let server: ReceiptScan;
  try {
    const res = await Promise.race([ask, timeout]);
    if (!res || res.status < 200 || res.status >= 300) return null;
    const body = JSON.parse(res.body) as { data: ReceiptScan | null };
    if (!body.data?.words.length) return null;
    server = body.data;
  } catch {
    return null;
  }

  const patch: AiPatch = {};
  const f = scan.fields;
  if (
    server.amount &&
    server.amount.value !== f.amount?.value &&
    (server.confidence === "high" || f.confidence !== "high")
  ) {
    const hit = f.candidates.find((c) => c.amount === server.amount!.value);
    patch.amount = { value: server.amount.value, words: hit?.words ?? [] };
  }
  const shop = server.merchant?.value.trim();
  if (
    shop &&
    shop.length >= 3 &&
    squash(shop) !== squash(f.merchant?.value ?? "")
  )
    patch.merchant = { value: shop, words: wordsFor(scan.words, shop) };
  if (server.date && server.date.value !== f.date?.value)
    patch.date = { value: server.date.value, words: f.date?.words ?? [] };
  if (
    server.category &&
    server.category.id !== scan.category?.id &&
    !scan.category?.reason.startsWith("Same as")
  )
    patch.category = server.category.reason.startsWith("Same as")
      ? server.category
      : { id: server.category.id, reason: "Suggested by AI" };
  if (server.note && server.note !== scan.note) patch.note = server.note;
  return patch;
}

/** Android: whether the API reads receipts for this user (cached). */
async function loadScanConfig() {
  if (!ANDROID || !currentToken()) return;
  try {
    await queryClient.fetchQuery({
      queryKey: SCAN_CONFIG,
      queryFn: () => call(api.receipts.config.get()),
      staleTime: 10 * 60_000,
    });
  } catch {}
}

/** The paper's corners on a photo (Vision), or null. Never throws. */
export async function detectPaper(uri: string): Promise<Quad | null> {
  try {
    const q = await FtReceipts?.detectReceipt(uri);
    if (q?.length !== 8) return null;
    return [
      [q[0]!, q[1]!],
      [q[2]!, q[3]!],
      [q[4]!, q[5]!],
      [q[6]!, q[7]!],
    ];
  } catch {
    return null;
  }
}

/** Quarter turns clockwise that make a photo upright; 0 on any doubt. */
export async function uprightTurns(uri: string): Promise<number> {
  try {
    return (await FtReceipts?.uprightTurns(uri)) ?? 0;
  } catch {
    return 0;
  }
}

/** A new photo: `image` turned `turns` quarter turns, `quad` flattened. */
export async function cropReceipt(
  image: ReceiptImage,
  quad: Quad,
  turns: number,
): Promise<ReceiptImage> {
  if (!FtReceipts) throw new Error("Cropping needs the phone app");
  return FtReceipts.cropImage(image.uri, quad.flat(), turns);
}

export const pickReceiptPhoto = () => FtReceipts?.pickPhoto() ?? null;
export const scanWithCamera = () => FtReceipts?.scanDocument() ?? null;
export const prewarmAI = () => {
  if (ANDROID) void loadScanConfig();
  else if (aiStatus() === "available") FtReceiptAI?.aiPrewarm();
};
/** Removes photos left by scans that never finished (app closed mid-way);
 * the ones queued for upload stay. */
export function sweepReceiptImages() {
  const keep = useOutbox
    .getState()
    .ops.flatMap((o) => (o.kind === "attach.add" ? [o.uri] : []));
  // Files a half-filled form still holds (`lib/drafts.ts`).
  for (const d of Object.values(useDraftStore.getState().drafts))
    keep.push(...((d.value as { photos?: string[] }).photos ?? []));
  FtReceipts?.sweepReceiptImages(keep);
}

/** Drops a photo that wasn't kept (cancelled scan, or uploaded). */
export const forgetReceiptImage = (uri: string) =>
  FtReceipts ? FtReceipts.removeReceiptImage(uri) : removeAndroidPhoto(uri);
