type Sums = Record<string, string | number | null | undefined>;

const n = (v: string | number | null | undefined) => Number(v ?? 0);

// Every number is paise. `lines` add up exactly to `balance`, and `gap.parts` to `gap.balanceMinusReportsNet`.
export function reconcileOf(raw: {
  ledger: Sums;
  moved: Sums;
  open: Sums;
  splits: Sums;
  counted: Sums;
}) {
  const { ledger, moved, open, splits, counted } = raw;
  const opening = n(open.opening);
  const income = n(ledger.income);
  const expense = n(ledger.expense);
  const separate = n(ledger.separate);
  const transfers = n(moved.incoming) - n(moved.outgoing);
  const balance = opening + income - expense + separate + transfers;

  const reportsNet = n(counted.income) - n(counted.expense);
  const archived = n(counted.archived);
  const lines = [
    {
      key: "opening",
      label: "Opening balances of active payment methods",
      amount: opening,
    },
    {
      key: "income",
      label: "Income in books that count toward totals",
      amount: income,
    },
    {
      key: "expense",
      label: "Expenses in books that count toward totals",
      amount: -expense,
    },
    {
      key: "separate",
      label: "Net of books kept separate from totals",
      amount: separate,
    },
    {
      key: "transfers",
      label: "Transfers to or from archived payment methods",
      amount: transfers,
    },
  ];
  return {
    currency: "INR",
    amounts: "paise, so 100 is ₹1",
    balance,
    balanceMeans:
      "Opening balances plus every transaction ever, in every book, on active payment methods, adjusted for transfers. Same as GET /api/accounts total.",
    lines,
    reports: {
      means:
        "Reports and the overview's thisMonth count only books marked included, on every payment method, and ignore opening balances and transfers.",
      income: n(counted.income),
      expense: n(counted.expense),
      net: reportsNet,
    },
    gap: {
      balanceMinusReportsNet: balance - reportsNet,
      parts: [
        { key: "opening", label: "Opening balances", amount: opening },
        {
          key: "separate",
          label: "Books kept separate from totals",
          amount: separate,
        },
        {
          key: "transfers",
          label: "Transfers to or from archived payment methods",
          amount: transfers,
        },
        {
          key: "archived",
          label: "Archived payment methods, still in reports",
          amount: -archived,
        },
      ],
    },
    splits: {
      means:
        'A split adds only your own share to transactions, as a debit noted "Split: ...". The rest is owed by or to other people and is not income or expense.',
      count: n(splits.count),
      billTotal: n(splits.total),
      yourShareRecorded: n(splits.recorded),
      notInTransactions: n(splits.total) - n(splits.recorded),
      skippedOwnShare: n(splits.skipped),
    },
  };
}
