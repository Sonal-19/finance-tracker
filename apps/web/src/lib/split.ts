import type { SplitMethod } from "$/lib/utils/split-shares";

import { formatAmount } from "./format";

export type { SplitMethod };
export type Relation = "friend" | "office" | "family" | "other";

export const RELATIONS: { value: Relation; label: string; short: string }[] = [
  { value: "friend", label: "Friend", short: "Friends" },
  { value: "office", label: "Office colleague", short: "Office" },
  { value: "family", label: "Family / relative", short: "Family" },
  { value: "other", label: "Other known person", short: "Others" },
];
export const relationLabel = (r: string) =>
  RELATIONS.find((x) => x.value === r)?.label ?? r;

export const SPLIT_METHODS: { value: SplitMethod; label: string }[] = [
  { value: "equal", label: "Equally" },
  { value: "exact", label: "Exact ₹" },
  { value: "percent", label: "By %" },
  { value: "shares", label: "Shares" },
];

// The share maths lives in the API's pure utils so the iOS app uses the
// same code (and it must match the server's `computeShares`).
export { previewShares } from "$/lib/utils/split-shares";

/** "98765 43210" → "919876543210" for wa.me links (India by default). */
export function waPhone(raw: string) {
  const d = raw.replace(/\D/g, "");
  if (d.length === 10) return `91${d}`;
  if (d.length === 11 && d.startsWith("0")) return `91${d.slice(1)}`;
  return d;
}

/** Sends a payment reminder: WhatsApp when there's a phone number, else
 * the share sheet, else the clipboard. Call it straight from a tap. */
export async function sendReminder(
  text: string,
  phone: string | null | undefined,
): Promise<"sent" | "copied"> {
  if (phone) {
    window.open(
      `https://wa.me/${waPhone(phone)}?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener",
    );
    return "sent";
  }
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return "sent";
    } catch {
      /* user cancelled: fall through to copy */
    }
  }
  await navigator.clipboard.writeText(text).catch(() => {});
  return "copied";
}

export function reminderText(
  name: string,
  amount: number,
  myName: string,
  /** Their share link, when there is one: every bill and a UPI QR. */
  link?: string,
) {
  const details = link ? ` All the bills and a UPI QR are here: ${link}` : "";
  return `Hi ${name.split(" ")[0]}, just a friendly reminder: you owe me ${formatAmount(amount)} from our shared expenses.${details} You can pay by UPI whenever convenient. Thanks! – ${myName.split(" ")[0]}`;
}
