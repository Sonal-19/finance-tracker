/**
 * What an edit changed on a shared bill, saved on its chat card and drawn by
 * the web and the phone app. Pure and React Native-safe.
 */
export type BillParty = { userId: number | null; name: string };
/** `percent` only when the bill is split by %. */
export type BillPart = { amount: number; percent: number | null };

export type BillChange =
  | {
      field: "name" | "date" | "method" | "category" | "note";
      from: string | null;
      to: string | null;
    }
  | { field: "total"; from: number; to: number }
  | { field: "paidBy"; from: BillParty; to: BillParty }
  /** `from` null = added to the bill, `to` null = taken off it. */
  | {
      field: "share";
      who: BillParty;
      from: BillPart | null;
      to: BillPart | null;
    };

/** One line of a change card; `from` / `to` null = there was / is nothing. */
export type ChangeLine = {
  key: string;
  label: string;
  from: string | null;
  to: string | null;
};

const LABELS = {
  name: "Name",
  date: "Date",
  method: "Split",
  category: "Category",
  note: "Note",
} as const;

export const SPLIT_METHOD_LABELS: Record<string, string> = {
  equal: "Equally",
  exact: "Exact amounts",
  percent: "By %",
  shares: "By shares",
};

/** Changes as lines for one viewer ("You" for `meId`). */
export function changeLines(
  changes: BillChange[],
  opts: {
    meId: number | null | undefined;
    amount: (paise: number) => string;
    day: (ymd: string) => string;
  },
): ChangeLine[] {
  const name = (w: BillParty) =>
    w.userId !== null && w.userId === opts.meId ? "You" : w.name;
  const part = (x: BillPart | null) =>
    x &&
    `${opts.amount(x.amount)}${x.percent === null ? "" : ` (${+x.percent.toFixed(2)}%)`}`;
  return changes.map((c, i): ChangeLine => {
    const key = `${c.field}:${i}`;
    if (c.field === "total")
      return {
        key,
        label: "Total",
        from: opts.amount(c.from),
        to: opts.amount(c.to),
      };
    if (c.field === "paidBy")
      return { key, label: "Paid by", from: name(c.from), to: name(c.to) };
    if (c.field === "share") {
      const who = name(c.who);
      return {
        key,
        label: !c.from
          ? `${who} added`
          : !c.to
            ? `${who} removed`
            : who === "You"
              ? "Your share"
              : `${who}'s share`,
        from: part(c.from),
        to: part(c.to),
      };
    }
    const show = (v: string | null) =>
      v === null
        ? null
        : c.field === "date"
          ? opts.day(v)
          : c.field === "method"
            ? (SPLIT_METHOD_LABELS[v] ?? v)
            : v;
    return { key, label: LABELS[c.field], from: show(c.from), to: show(c.to) };
  });
}

type Bill = {
  description: string;
  total: number;
  date: string;
  method: string;
  note: string | null;
  category: string | null;
  payer: BillParty & { key: string };
  /** `key` tells people apart (names can repeat). */
  shares: (BillParty & BillPart & { key: string })[];
};
export type BillSnapshot = Bill;

const party = ({ userId, name }: BillParty): BillParty => ({ userId, name });
const partOf = ({ amount, percent }: BillPart): BillPart => ({
  amount,
  percent,
});

/** Everything the people on a bill can see that differs between two states. */
export function billChanges(was: Bill, now: Bill): BillChange[] {
  const out: BillChange[] = [];
  const text = (
    field: "name" | "date" | "method" | "category" | "note",
    from: string | null,
    to: string | null,
  ) => {
    if (from !== to) out.push({ field, from, to });
  };
  text("name", was.description, now.description);
  if (was.total !== now.total)
    out.push({ field: "total", from: was.total, to: now.total });
  if (was.payer.key !== now.payer.key)
    out.push({
      field: "paidBy",
      from: party(was.payer),
      to: party(now.payer),
    });
  text("method", was.method, now.method);
  for (const b of was.shares) {
    const a = now.shares.find((x) => x.key === b.key);
    if (!a)
      out.push({ field: "share", who: party(b), from: partOf(b), to: null });
    else if (a.amount !== b.amount || a.percent !== b.percent)
      out.push({
        field: "share",
        who: party(a),
        from: partOf(b),
        to: partOf(a),
      });
  }
  for (const a of now.shares)
    if (!was.shares.some((x) => x.key === a.key))
      out.push({ field: "share", who: party(a), from: null, to: partOf(a) });
  text("date", was.date, now.date);
  text("category", was.category, now.category);
  text("note", was.note, now.note);
  return out;
}
