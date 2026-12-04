import { formatAmount } from "./money";

export type SplitMethod = "equal" | "exact" | "percent" | "shares";

type Participant = { key: string; value: number };

/**
 * Client preview of the server's share maths (apps/api/src/lib/services/split-service.ts).
 * Works on integer amounts (the API's unit) so the numbers match what gets saved.
 */
export function previewShares(
  total: number,
  method: SplitMethod,
  participants: Participant[],
): { amounts: Record<string, number>; error: string | null } {
  const n = participants.length;
  const amounts: Record<string, number> = {};
  if (!n || !(total > 0)) return { amounts, error: null };

  const spread = (arr: number[]) => {
    let diff = total - arr.reduce((a, b) => a + b, 0);
    for (let i = 0; diff !== 0; i = (i + 1) % arr.length) {
      const step = diff > 0 ? 1 : -1;
      arr[i] = (arr[i] ?? 0) + step;
      diff -= step;
    }
    return arr;
  };
  const values = participants.map((p) => p.value || 0);
  let parts: number[];
  let error: string | null = null;
  switch (method) {
    case "equal":
      parts = spread(Array(n).fill(Math.floor(total / n)));
      break;
    case "exact": {
      parts = values.map(Math.round);
      const left = total - parts.reduce((a, b) => a + b, 0);
      if (left !== 0)
        error =
          left > 0
            ? `${formatAmount(left)} left to assign`
            : `${formatAmount(-left)} over the total`;
      break;
    }
    case "percent": {
      const sum = values.reduce((a, b) => a + b, 0);
      parts = values.map((v) => Math.floor((total * v) / 100));
      if (Math.abs(sum - 100) > 0.01)
        error = `${+(100 - sum).toFixed(2)}% left to assign`;
      else parts = spread(parts);
      break;
    }
    case "shares": {
      const sum = values.reduce((a, b) => a + b, 0);
      if (sum <= 0) {
        parts = values.map(() => 0);
        error = "Give everyone a number of shares";
      } else parts = spread(values.map((v) => Math.floor((total * v) / sum)));
      break;
    }
  }
  participants.forEach((p, i) => {
    amounts[p.key] = parts[i] ?? 0;
  });
  return { amounts, error };
}
