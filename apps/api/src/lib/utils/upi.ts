/**
 * The `upi://pay` link every UPI app's QR scanner understands. Only ever
 * drawn as a QR (web link pages, share cards): never opened or linked,
 * NPCI blocks payments started from links. React Native-safe.
 */
export function upiLink(o: {
  id: string;
  payeeName: string;
  /** Paise; omitted (or 0) lets the payer type one. */
  amount?: number;
  note?: string;
}) {
  const q = new URLSearchParams({ pa: o.id, pn: o.payeeName, cu: "INR" });
  if (o.amount && o.amount > 0) q.set("am", (o.amount / 100).toFixed(2));
  if (o.note) q.set("tn", o.note.slice(0, 50));
  // UPI apps expect spaces as %20 and the `@` of the ID left as it is.
  return `upi://pay?${q.toString().replace(/\+/g, "%20").replace(/%40/g, "@")}`;
}
