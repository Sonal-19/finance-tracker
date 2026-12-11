/**
 * What "Share" sends, shared by the API (`USER_CONFIG.SHARE` defaults and
 * validation), the web settings and the phone's share screen. Plain data and
 * string building only: React Native-safe.
 */

import { upiLink } from "./upi";

/** The picture, a text message, or both together. */
export const SHARE_FORMATS = ["photo", "text", "both"] as const;
export type ShareFormat = (typeof SHARE_FORMATS)[number];

/** The picture's look: "theme" follows the app's current mode. */
export const SHARE_TEMPLATES = ["theme", "light", "dark", "amoled"] as const;
export type ShareTemplate = (typeof SHARE_TEMPLATES)[number];

/** How QR codes on a shared picture are drawn; every style keeps the owl in the middle. */
export const SHARE_QR_STYLES = ["dots", "smooth", "square"] as const;
export type QrStyle = (typeof SHARE_QR_STYLES)[number];
export const DEFAULT_QR_STYLE: QrStyle = "dots";

export const QR_STYLE_LABEL: Record<QrStyle, string> = {
  dots: "Dots",
  smooth: "Smooth",
  square: "Classic",
};

export const SHARE_VISIBILITY = ["shown", "hidden"] as const;
export type ShareVisibility = (typeof SHARE_VISIBILITY)[number];

/** The parts of a shared entry the user can leave out. `UPI` is the
 * sharer's UPI QR (and ID), so whoever gets it can scan and pay. */
export const SHARE_FIELDS = [
  "AMOUNT",
  "NOTE",
  "CATEGORY",
  "DATE",
  "UPI",
] as const;
export type ShareField = (typeof SHARE_FIELDS)[number];

export const SHARE_FIELD_LABEL: Record<ShareField, string> = {
  AMOUNT: "Amount",
  NOTE: "Note",
  CATEGORY: "Category",
  DATE: "Date",
  UPI: "UPI QR",
};

export type SharePrefs = {
  FORMAT: ShareFormat;
  TEMPLATE: ShareTemplate;
  QR: QrStyle;
} & Record<ShareField, ShareVisibility>;

/** Ready to go without touching anything: the picture, everything on it. */
export const SHARE_DEFAULTS: SharePrefs = {
  FORMAT: "photo",
  TEMPLATE: "theme",
  QR: DEFAULT_QR_STYLE,
  AMOUNT: "shown",
  NOTE: "shown",
  CATEGORY: "shown",
  DATE: "shown",
  UPI: "shown",
};

export const sendsPhoto = (f: ShareFormat) => f !== "text";
export const sendsText = (f: ShareFormat) => f !== "photo";

/** A transaction or a split balance, as the share screen has it. */
export type ShareSubject =
  | {
      kind: "txn";
      note: string | null;
      category: string;
      amount: number;
      type: "credit" | "debit";
      /** yyyy-MM-dd */
      date: string;
      split: boolean;
    }
  | {
      kind: "balance";
      name: string;
      me: string | null;
      /** + they owe the sharer, − the sharer owes them (paise). */
      net: number;
    };

/** What a card or a message shows of a transaction, after the prefs. */
export function visibleTxn(
  s: Extract<ShareSubject, { kind: "txn" }>,
  prefs: SharePrefs,
) {
  const note = prefs.NOTE === "shown" ? s.note?.trim() || null : null;
  const category = prefs.CATEGORY === "shown" ? s.category : null;
  return {
    amount: prefs.AMOUNT === "shown" ? s.amount : null,
    date: prefs.DATE === "shown" ? s.date : null,
    /** The headline: the note, else the category, else a plain word. */
    title:
      note ??
      category ??
      (s.split ? "Split bill" : s.type === "credit" ? "Income" : "Expense"),
    /** The category under a note (not repeated when it is the title). */
    sub: note && category ? category : null,
  };
}

export type ShareUpi = { id: string; payeeName: string; link: string };

/**
 * The sharer's UPI QR for this share, or null: no UPI ID saved, left out,
 * or a balance nobody owes the sharer (they owe, or it's settled). A
 * balance owed to the sharer fills in the amount, unless the amount is
 * hidden (a scan would show it).
 */
export function shareUpi(
  s: ShareSubject,
  prefs: SharePrefs,
  me: { upiId: string | null; name: string | null } | null,
): ShareUpi | null {
  const id = me?.upiId?.trim();
  if (!id || prefs.UPI !== "shown") return null;
  if (s.kind === "balance" && s.net < 1) return null;
  const payeeName = me?.name?.trim() || id;
  const amount =
    s.kind === "balance" && prefs.AMOUNT === "shown" ? s.net : undefined;
  return { id, payeeName, link: upiLink({ id, payeeName, amount }) };
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/**
 * The message sent with (or instead of) the picture. `fmt` keeps amounts
 * and days in the caller's own formatting (`formatAmount`, `formatDay`).
 */
export function shareText(
  s: ShareSubject,
  prefs: SharePrefs,
  fmt: { amount: (paise: number) => string; day: (ymd: string) => string },
  upi: ShareUpi | null = null,
) {
  const lines: string[] = [];
  if (s.kind === "txn") {
    const v = visibleTxn(s, prefs);
    const verb = s.split
      ? "My share of a split bill"
      : s.type === "credit"
        ? "Received"
        : "Spent";
    const head =
      v.amount !== null ? `${verb} ${fmt.amount(Math.abs(v.amount))}` : verb;
    lines.push(`${head}: ${v.title}`);
    const meta = [v.sub, v.date ? fmt.day(v.date) : null].filter(Boolean);
    if (meta.length) lines.push(meta.join(" · "));
  } else {
    const me = s.me ? firstName(s.me) : "me";
    const them = firstName(s.name);
    const settled = Math.abs(s.net) < 1;
    const amount =
      prefs.AMOUNT === "shown" ? ` ${fmt.amount(Math.abs(s.net))}` : "";
    lines.push(
      settled
        ? `${them} and ${me} are all square.`
        : s.net > 0
          ? `${them} owes ${me}${amount}.`
          : `${me} owes ${them}${amount}.`,
    );
  }
  if (upi) lines.push(`UPI: ${upi.id}`);
  lines.push("Tracked with SpentOwl · spentowl.com");
  return lines.join("\n");
}
