// Only ever drawn as a QR, never opened or linked: NPCI blocks payments started from links.
export function upiLink(o: {
  id: string;
  payeeName: string;
  amount?: number;
  note?: string;
}) {
  const q = new URLSearchParams({ pa: o.id, pn: o.payeeName, cu: "INR" });
  if (o.amount && o.amount > 0) q.set("am", (o.amount / 100).toFixed(2));
  if (o.note) q.set("tn", o.note.slice(0, 50));
  return `upi://pay?${q.toString().replace(/\+/g, "%20").replace(/%40/g, "@")}`;
}
