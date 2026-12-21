import { db } from "$/db";
import { p } from "$/db/prepared";
import {
  type SelectCategory,
  type SelectUser,
  transactionsTable as T,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import { today } from "$/lib/utils/period";
import {
  normalizeWord,
  readReceipt,
  type ReceiptFields,
  receiptNote,
} from "$/lib/utils/receipt";
import { guessAccount, guessCategoryByWords } from "$/lib/utils/receipt-guess";
import { and, desc, eq, ilike, isNull } from "drizzle-orm";

import {
  isImageType,
  MAX_ATTACHMENT_BYTES,
  sniffType,
} from "./attachment-service";
import { DocumentAiError, documentAiService } from "./document-ai-service";
import { rateLimitService } from "./rate-limit-service";
import { systemConfigService } from "./system-config-service";

const DAY = 24 * 60 * 60 * 1000;

/** The category of the user's last own entry whose note starts like the merchant. */
const lastFromMerchantQuery = db
  .select({ categoryId: T.categoryId })
  .from(T)
  .where(
    and(
      eq(T.userId, p("userId")),
      eq(T.type, p("type")),
      ilike(T.note, p("like")),
      isNull(T.splitId),
      isNull(T.sharedSplitId),
    ),
  )
  .orderBy(desc(T.date), desc(T.id))
  .limit(1)
  .prepare("receipt_last_from_merchant");

const categoriesQuery = db.query.categoriesTable
  .findMany({ where: { userId: p("userId") } })
  .prepare("receipt_categories");

const accountsQuery = db.query.accountsTable
  .findMany({ where: { userId: p("userId") } })
  .prepare("receipt_accounts");

/** "Like your last bill from X" when this shop was seen before, else the
 * category the receipt's words point to most. */
async function guessCategory(
  userId: number,
  f: ReceiptFields,
  text: string,
  categories: SelectCategory[],
): Promise<{ id: number; reason: string } | null> {
  const own = categories.filter((c) => c.type === f.type);
  if (f.merchant && f.merchant.value.length >= 3) {
    const like = `${f.merchant.value.slice(0, 40).replace(/[%_\\]/g, "\\$&")}%`;
    const [last] = await lastFromMerchantQuery.execute({
      userId,
      type: f.type,
      like,
    });
    if (last && own.some((c) => c.id === last.categoryId))
      return {
        id: last.categoryId,
        reason: `Same as your last bill from ${f.merchant.value}`,
      };
  }
  return guessCategoryByWords(f.type, text, categories);
}

/** OCR + reading + the user's own guesses, ready for the review screen. */
async function read(userId: number, data: Uint8Array, mimeType: string) {
  const started = Date.now();
  const page = await documentAiService.read(data, mimeType);
  const fields = readReceipt(page, today());
  const words = page.words.map((w) => ({ t: normalizeWord(w.text), b: w.box }));
  const text = words.map((w) => w.t).join(" ");

  const [categories, accounts] = await Promise.all([
    categoriesQuery.execute({ userId }),
    accountsQuery.execute({ userId }),
  ]);
  const [category, account] = await Promise.all([
    guessCategory(userId, fields, text, categories),
    guessAccount(text, accounts),
  ]);

  return {
    /** the image's pixel size as read (upright) */
    width: page.width,
    height: page.height,
    /** quarter turns clockwise that make the photo as sent upright; the
     * boxes are already in that upright frame */
    turns: page.turns ?? 0,
    /** every word with its normalised box [left, top, right, bottom] */
    words,
    ...fields,
    note: receiptNote(fields),
    category,
    account,
    ms: Date.now() - started,
  };
}
export type ReceiptScan = Awaited<ReturnType<typeof read>>;

/** Reads a photo of a bill and suggests the transaction. Nothing is stored:
 * the photo is attached through /attachments once the entry is saved. */
class ReceiptService {
  /** Whether this user gets the scan button right now. */
  canScan(user: Pick<SelectUser, "role">) {
    if (!documentAiService.configured) return false;
    const { AVAILABILITY } = systemConfigService.SYSTEM_CONFIG.SCAN;
    return (
      AVAILABILITY === "everyone" ||
      (AVAILABILITY === "admins" && user.role === "admin")
    );
  }

  config(user: Pick<SelectUser, "role">) {
    return {
      available: this.canScan(user),
      /** the server has Google credentials (shown on the admin page) */
      configured: documentAiService.configured,
    };
  }

  async scan(user: Pick<SelectUser, "id" | "role">, file: File) {
    if (!this.canScan(user))
      throw new AppError(403, "Receipt scanning isn't available");
    const { DAILY_LIMIT_PER_USER: limit } =
      systemConfigService.SYSTEM_CONFIG.SCAN;
    const key = `scan:${user.id}`;
    if (limit > 0 && rateLimitService.isOver(key, limit))
      throw new AppError(
        429,
        `You've scanned ${limit} receipts today. Try again tomorrow.`,
      );
    if (file.size > MAX_ATTACHMENT_BYTES)
      throw new AppError(413, "Photos can be up to 10 MB");
    const data = new Uint8Array(await file.arrayBuffer());
    const type = sniffType(data);
    if (!type || !isImageType(type))
      throw new AppError(415, "Scan a JPG, PNG or WebP photo");
    try {
      const scan = await read(user.id, data, type);
      // Only scans that reached Google count towards the limit.
      if (limit > 0) rateLimitService.hit(key, limit, DAY);
      return scan;
    } catch (e) {
      if (e instanceof DocumentAiError)
        throw new AppError(e.retryable ? 503 : 502, e.message);
      throw e;
    }
  }
}

export const receiptService = new ReceiptService();
