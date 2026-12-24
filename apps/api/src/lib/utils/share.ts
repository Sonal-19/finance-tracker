import { upiLink } from "./upi";

export const SHARE_FORMATS = ["photo", "text", "both"] as const;
export type ShareFormat = (typeof SHARE_FORMATS)[number];

export const SHARE_TEMPLATES = ["theme", "light", "dark", "amoled"] as const;
export type ShareTemplate = (typeof SHARE_TEMPLATES)[number];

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

export type ShareSubject =
  | {
      kind: "txn";
      note: string | null;
      category: string;
      amount: number;
      type: "credit" | "debit";
      date: string;
      split: boolean;
    }
  | {
      kind: "balance";
      name: string;
      me: string | null;
      net: number;
    };

export function visibleTxn(
  s: Extract<ShareSubject, { kind: "txn" }>,
  prefs: SharePrefs,
) {
  const note = prefs.NOTE === "shown" ? s.note?.trim() || null : null;
  const category = prefs.CATEGORY === "shown" ? s.category : null;
  return {
    amount: prefs.AMOUNT === "shown" ? s.amount : null,
    date: prefs.DATE === "shown" ? s.date : null,
    title:
      note ??
      category ??
      (s.split ? "Split bill" : s.type === "credit" ? "Income" : "Expense"),
    sub: note && category ? category : null,
  };
}

export type ShareUpi = { id: string; payeeName: string; link: string };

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
