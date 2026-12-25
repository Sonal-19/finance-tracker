export type LedgerEntry = {
  bill: number | null;
  // Positive: they owe me more. A payment from them is negative.
  amount: number;
  date: string;
  at: number;
};

// Payments cover what was open when they were recorded, oldest bill first; the
// rest waits for the next bill. Returns what is still unpaid of every bill.
export function settleInOrder(entries: LedgerEntry[]): Map<number, number> {
  const left = new Map<number, number>();
  let open: { bill: number; amount: number; date: string }[] = [];
  let credit = 0;
  let net = 0;
  const ordered = [...entries].sort(
    (a, b) =>
      a.at - b.at ||
      Number(a.bill === null) - Number(b.bill === null) ||
      (a.bill ?? 0) - (b.bill ?? 0),
  );
  for (const e of ordered) {
    net += e.amount;
    if (e.bill === null) credit += e.amount;
    else {
      left.set(e.bill, Math.abs(e.amount));
      open.push({ bill: e.bill, amount: e.amount, date: e.date });
      open.sort((a, b) => a.date.localeCompare(b.date) || a.bill - b.bill);
    }
    for (const b of open) {
      if (net !== 0 && Math.sign(b.amount) !== -Math.sign(credit)) continue;
      const cover =
        net === 0
          ? Math.abs(b.amount)
          : Math.min(Math.abs(b.amount), Math.abs(credit));
      credit += Math.sign(b.amount) * cover;
      b.amount -= Math.sign(b.amount) * cover;
      left.set(b.bill, Math.abs(b.amount));
    }
    if (net === 0) credit = 0;
    open = open.filter((b) => b.amount !== 0);
  }
  return left;
}

// `left` is null for a bill no payment has touched.
export function paidText(
  left: number | null | undefined,
  amount: (paise: number) => string,
) {
  if (left === null || left === undefined) return null;
  return left < 1 ? "Paid" : `${amount(left)} left`;
}
