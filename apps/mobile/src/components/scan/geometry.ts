import type { AiPatch, Scan } from "@/lib/receipt";
import type { FieldKey } from "@/lib/scan-store";
import type { ReceiptImage } from "../../../modules/ft-native";

/** The assistant glow, same as the web's scan-fx. Decorative only (never
 * behind text), so not theme tokens. */
export const GLOW = [
  "#ff4fd8",
  "#a35cff",
  "#4d8dff",
  "#2de2e6",
  "#ffb547",
] as const;

export const HEADER = 56;

export type Rect = { x: number; y: number; w: number; h: number };

export type FieldGroup = {
  key: FieldKey;
  label: string;
  ids: number[];
  color: string;
};

export const fromYmd = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1, 12);
};
export const prettyDate = (s: string) =>
  fromYmd(s).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** The words' box, as fractions of the photo. */
export function unionBox(words: Scan["words"], ids: number[]) {
  const boxes = ids.map((i) => words[i]?.b).filter((b) => !!b);
  if (!boxes.length) return null;
  return [
    Math.min(...boxes.map((b) => b[0])),
    Math.min(...boxes.map((b) => b[1])),
    Math.max(...boxes.map((b) => b[2])),
    Math.max(...boxes.map((b) => b[3])),
  ] as const;
}

/** A photo's size when fitted into an area. */
export function fit(img: ReceiptImage, area: Rect): Rect {
  const s = Math.min(area.w / img.width, area.h / img.height);
  const w = img.width * s;
  const h = img.height * s;
  return { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h };
}

/** Which words became which field (the AI's pick wins). */
export function fieldGroups(
  scan: Scan | null,
  ai: AiPatch | null,
  colors: { amount: string; merchant: string },
): FieldGroup[] {
  if (!scan) return [];
  const f = scan.fields;
  const out: FieldGroup[] = [];
  const amount = ai?.amount?.words ?? f.amount?.words ?? [];
  if (amount.length)
    out.push({
      key: "amount",
      label: "Total",
      ids: amount,
      color: colors.amount,
    });
  const shop = ai?.merchant?.words ?? f.merchant?.words ?? [];
  if (shop.length)
    out.push({
      key: "merchant",
      label: "Shop",
      ids: shop,
      color: colors.merchant,
    });
  const date = f.date?.words ?? [];
  if (date.length)
    out.push({ key: "date", label: "Date", ids: date, color: GLOW[2] });
  return out;
}
