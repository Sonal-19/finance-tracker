/**
 * Reads a payment out of text shared to the app (a bank SMS, "You paid ₹500
 * to …" from a payment app, a link): which way the money went, how much, who
 * with and when. Whatever it can't tell stays null and the entry's form is
 * filled in by hand. React Native-safe.
 */
export type SharedPayment = {
  type: "debit" | "credit";
  /** Paise. */
  amount: number | null;
  /** yyyy-MM-dd, never after `today`. */
  date: string | null;
  note: string;
};

const MONEY =
  /(?:₹|\brs\.?|\binr\b)\s*(\d[\d,]*(?:\.\d{1,2})?)|\b(\d[\d,]*(?:\.\d{1,2})?)\s*(?:\/-|rupees\b|inr\b)/gi;
/** Right before an amount: it's what is left, not what was paid. */
const NOT_PAID = /(?:\bbal(?:ance)?|\blimit|\bdue|\bcashback)\b[^\d₹]{0,24}$/i;
const OUT =
  /\b(?:debited|spent|paid|sent|withdrawn|purchase[d]?|transferred|payment of|charged)\b/i;
const IN = /\b(?:credited|received|refund(?:ed)?|deposited|reversed)\b/i;
const URL = /\bhttps?:\/\/\S+/gi;

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");

function amountOf(text: string) {
  for (const m of text.matchAll(MONEY)) {
    if (NOT_PAID.test(text.slice(0, m.index))) continue;
    const paise = Math.round(
      Number((m[1] ?? m[2] ?? "").replace(/,/g, "")) * 100,
    );
    if (paise > 0 && Number.isSafeInteger(paise)) return paise;
  }
  return null;
}

/** The verb that comes first: "debited for ₹240; SWIGGY credited" is money
 * out. */
function typeOf(text: string): SharedPayment["type"] {
  const into = text.search(IN);
  const out = text.search(OUT);
  return into >= 0 && (out < 0 || into < out) ? "credit" : "debit";
}

function dateOf(text: string, today: string) {
  const make = (y: string, m: number, d: string) => {
    const year = y.length === 2 ? `20${y}` : y;
    const day = `${year}-${String(m).padStart(2, "0")}-${d.padStart(2, "0")}`;
    const at = new Date(`${day}T00:00:00Z`);
    const real =
      !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === day;
    return real && day <= today ? day : null;
  };
  const iso = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return make(iso[1]!, Number(iso[2]), iso[3]!);
  const named = text.match(
    /\b(\d{1,2})[\s-]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,'’-]*(20\d{2}|\d{2})\b/i,
  );
  if (named)
    return make(
      named[3]!,
      MONTHS.indexOf(named[2]!.toLowerCase()) + 1,
      named[1]!,
    );
  const plain = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2}|\d{2})\b/);
  return plain ? make(plain[3]!, Number(plain[2]), plain[1]!) : null;
}

/** Where a name ends: the next detail of the message. */
const END =
  /\s+(?:on|via|using|from|to|at|by|for|through|with|ref|upi|txn|dated|is|was|has|your)\b|[;,(\n]|\.(?:\s|$)|\s[-–|]\s/i;
/** "to your a/c XX1234" isn't who was paid. */
const NOT_NAME =
  /^(?:(?:your|my|you|me|the|a\/?c|acct?|account|bank|card|rs|inr)(?![a-z])|x{2,}\d|[*₹\d])/i;

function payeeOf(text: string, type: SharedPayment["type"]) {
  const lead =
    type === "credit" ? /\b(?:from|by)\s+/gi : /\b(?:to|at|towards)\s+/gi;
  for (const m of text.matchAll(lead)) {
    const rest = text
      .slice(m.index + m[0].length)
      .replace(/^(?:vpa|upi id|m\/s\.?)\s+/i, "");
    const name = rest.split(END)[0]!.trim();
    if (name.length >= 2 && name.length <= 60 && !NOT_NAME.test(name))
      return name;
  }
  // "Acct XX123 debited for Rs 240 on 05-Dec-26; SWIGGY credited."
  if (type === "debit")
    return text.match(/[;&]\s*([^;.\n]{2,60}?)\s+credited\b/i)?.[1] ?? null;
  return null;
}

export function readSharedText(raw: string, today: string): SharedPayment {
  const text = raw.replace(/\r/g, "").trim();
  const words = text
    .replace(URL, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
  const amount = amountOf(words);
  const type = typeOf(words);
  const link = text.match(URL)?.[0];
  const note =
    (amount ? payeeOf(words, type) : null) ??
    words.split("\n").find((l) => l.trim()) ??
    link?.replace(/^https?:\/\/(?:www\.)?/, "").split(/[/?#]/)[0] ??
    "";
  return {
    type,
    amount,
    date: amount ? dateOf(words, today) : null,
    note: note.trim().slice(0, 120),
  };
}
