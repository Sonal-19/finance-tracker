import type { SplitMethod } from "$/db/schema";
import { formatAmount } from "$/lib/utils/money";

export type Participant = { personId: number | null; value?: number };

type ShareResult =
  | {
      ok: true;
      shares: {
        personId: number | null;
        amount: number;
        value: number | null;
      }[];
    }
  | { ok: false; message: string };

function spreadRemainder(amounts: number[], total: number) {
  let diff = total - amounts.reduce((a, b) => a + b, 0);
  for (let i = 0; diff !== 0 && amounts.length; i = (i + 1) % amounts.length) {
    const step = diff > 0 ? 1 : -1;
    amounts[i] = (amounts[i] ?? 0) + step;
    diff -= step;
  }
  return amounts;
}

// Shares always add up exactly. Must match the web's `previewShares`.
export function computeShares(
  total: number,
  method: SplitMethod,
  participants: Participant[],
): ShareResult {
  const n = participants.length;
  if (n === 0)
    return { ok: false, message: "Add at least one person to split with" };
  const seen = new Set(participants.map((x) => x.personId ?? "me"));
  if (seen.size !== n) return { ok: false, message: "Someone is listed twice" };

  const values = participants.map((x) => x.value ?? 0);
  let amounts: number[];
  switch (method) {
    case "equal":
      amounts = spreadRemainder(Array(n).fill(Math.floor(total / n)), total);
      break;
    case "exact": {
      amounts = values.map(Math.round);
      if (amounts.some((a) => a < 0))
        return { ok: false, message: "Amounts can't be negative" };
      const sum = amounts.reduce((a, b) => a + b, 0);
      if (sum !== total)
        return {
          ok: false,
          message: `Amounts add up to ${formatAmount(sum)} but the total is ${formatAmount(total)}`,
        };
      break;
    }
    case "percent": {
      const sum = values.reduce((a, b) => a + b, 0);
      if (values.some((v) => v < 0) || Math.abs(sum - 100) > 0.01)
        return {
          ok: false,
          message: `Percentages add up to ${+sum.toFixed(2)}%, not 100%`,
        };
      amounts = spreadRemainder(
        values.map((v) => Math.floor((total * v) / 100)),
        total,
      );
      break;
    }
    case "shares": {
      const sum = values.reduce((a, b) => a + b, 0);
      if (values.some((v) => v < 0) || sum <= 0)
        return { ok: false, message: "Give everyone a number of shares" };
      amounts = spreadRemainder(
        values.map((v) => Math.floor((total * v) / sum)),
        total,
      );
      break;
    }
  }
  return {
    ok: true,
    shares: participants.map((x, i) => ({
      personId: x.personId,
      amount: amounts[i] ?? 0,
      value: method === "equal" ? null : (values[i] ?? 0),
    })),
  };
}
