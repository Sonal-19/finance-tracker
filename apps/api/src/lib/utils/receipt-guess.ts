// Guesses from a receipt's words that need the user's own categories and
// payment methods. Pure, shared by the API (`receipt-service.ts`, which adds
// "same as your last bill from X" from the database) and the iPhone app's
// on-device scan.

import type { ReceiptFields } from "./receipt";

type Category = { id: number; name: string; type: "credit" | "debit" };
type Account = { id: number; name: string; type: string; status: string };

export type Guess = { id: number; reason: string };

/** What kind of spend the receipt's words point to, and how to recognise
 * the user's category for it by name (they may have renamed the defaults). */
export const INTENTS: { name: RegExp; words: RegExp }[] = [
  {
    name: /food|dining|restaurant|eat|meal|cafe/i,
    words:
      /\b(?:biryani|paneer|thali|pizza|burger|restaurant|dhaba|caf[eé]|coffee|chai|tea|sweets?|dosa|idli|naan|roti|dal|curry|masala|tikka|garlic\s*bread|sandwich|momos?|noodles|kitchen|bakery|cake|zomato|swiggy|dine|dining|kfc|mcdonald'?s?|domino'?s|starbucks|subway|meal|combo|beverages?|juice|shake|ice\s*cream|lassi|paratha|chicken|mutton|veg|tandoor|bistro|eatery|food|kulcha|chole|samosa|pastry|menu|reorder|serves\s*\d)\b/gi,
  },
  {
    name: /grocer|kirana|supermarket|provision/i,
    words:
      /\b(?:grocery|groceries|kirana|supermarket|hypermarket|mart|bigbasket|blinkit|zepto|instamart|dmart|jiomart|vegetables?|fruits?|milk|atta|flour|ghee|oil|sugar|salt|eggs?|bread|curd|dairy|provision|general\s*store)\b/gi,
  },
  {
    name: /fuel|petrol|diesel|cng/i,
    words:
      /\b(?:petrol|diesel|fuel|cng|hpcl|iocl|indian\s*oil|bharat\s*petroleum|bpcl|hp\s*petrol|shell|nozzle|pump|filling\s*station)\b/gi,
  },
  {
    name: /medic|health|pharma|doctor|hospital/i,
    words:
      /\b(?:pharmacy|chemist|medical|medicines?|hospital|clinic|apollo|medplus|1mg|pharmeasy|netmeds|tablets?|tab|cap|syrup|doctor|dr|diagnostics?|lab|pathology|consultation|opd)\b/gi,
  },
  {
    name: /travel|transport|commute|cab|taxi|trip/i,
    words:
      /\b(?:uber|ola|rapido|irctc|railways?|train|flight|airlines?|indigo|air\s*india|vistara|makemytrip|goibibo|ixigo|bus|redbus|metro|taxi|cab|toll|fastag|parking|hotel|boarding|pnr|trip|ride)\b/gi,
  },
  {
    name: /shop/i,
    words:
      /\b(?:amazon|flipkart|myntra|ajio|meesho|nykaa|mall|fashion|apparel|shirt|t-shirt|jeans|shoes|footwear|electronics|croma|reliance\s*digital|decathlon|ikea|lifestyle|westside|pantaloons|zudio|max)\b/gi,
  },
  {
    name: /bill|utilit|recharge/i,
    words:
      /\b(?:electricity|recharge|broadband|wifi|wi-fi|airtel|jio|vodafone|bsnl|dth|tata\s*play|gas\s*cylinder|lpg|water\s*bill|postpaid|prepaid|bill\s*payment|kwh|units\s*consumed)\b/gi,
  },
  {
    name: /entertain|movie|fun|leisure/i,
    words:
      /\b(?:movie|cinema|pvr|inox|cinepolis|bookmyshow|netflix|spotify|hotstar|prime\s*video|concert|show|tickets?|game|gaming|amusement|bowling)\b/gi,
  },
  {
    name: /educat|study|school|course|tuition/i,
    words:
      /\b(?:school|college|university|tuition|course|fees|udemy|coursera|stationery|books?|notebook|exam)\b/gi,
  },
  {
    name: /personal|care|salon|groom|beauty/i,
    words:
      /\b(?:salon|spa|parlour|parlor|haircut|barber|grooming|cosmetics|beauty|facial|manicure|pedicure)\b/gi,
  },
  { name: /insur/i, words: /\b(?:insurance|premium|policy|lic)\b/gi },
  {
    name: /rent|housing/i,
    words: /\b(?:rent|landlord|lease|pg\s*charges)\b/gi,
  },
];

/** The category the receipt's words point to most (a refund category for
 * money received). */
export function guessCategoryByWords<C extends Category>(
  type: ReceiptFields["type"],
  text: string,
  categories: C[],
): Guess | null {
  const own = categories.filter((c) => c.type === type);
  if (type === "credit") {
    const refund = own.find((c) => /refund/i.test(c.name));
    return refund ? { id: refund.id, reason: "Looks like a refund" } : null;
  }
  let best: { cat: C; hits: number; word: string } | null = null;
  for (const intent of INTENTS) {
    const hits = text.match(intent.words);
    if (!hits?.length) continue;
    const cat = own.find((c) => intent.name.test(c.name));
    if (cat && (!best || hits.length > best.hits))
      best = { cat, hits: hits.length, word: hits[0]!.toLowerCase() };
  }
  return best ? { id: best.cat.id, reason: `Spotted “${best.word}”` } : null;
}

/** The payment method, only when the receipt names it plainly: the last
 * four card digits in an account's name, or cash / UPI / a wallet. */
export function guessAccount<A extends Account>(
  text: string,
  accounts: A[],
): Guess | null {
  const active = accounts.filter((a) => a.status === "active");
  const last4 = text.match(
    /(?:x{2,}|\*{2,}|ending\s*(?:in|with)?\s*|card\s*no\.?\s*:?\s*\S*)(\d{4})\b/i,
  )?.[1];
  if (last4) {
    const hit = active.find((a) => a.name.includes(last4));
    if (hit) return { id: hit.id, reason: `Card ending ${last4}` };
  }
  const kinds: [RegExp, (a: A) => boolean, string][] = [
    [
      /\b(?:upi|gpay|google\s*pay|phonepe|paytm|bhim)\b/i,
      (a) => /upi|gpay|google\s*pay|phonepe|paytm|bhim/i.test(a.name),
      "Paid by UPI",
    ],
    [
      /\bcash\b(?!\s*back)/i,
      (a) => a.type === "cash" || /cash/i.test(a.name),
      "Paid in cash",
    ],
  ];
  for (const [re, match, reason] of kinds) {
    if (!re.test(text)) continue;
    const hit = active.find(match);
    if (hit) return { id: hit.id, reason };
  }
  return null;
}
