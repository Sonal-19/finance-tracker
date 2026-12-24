import { sendShare } from "@/components/share/send";
import { formatAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { monthLong } from "@/lib/periods";

type Summary = {
  range: { from: string };
  current: { expense: number };
  expenseByCategory: { name: string; total: number }[];
};

export function monthText(s: Summary, running: boolean) {
  const title = `${monthLong(s.range.from)} ${s.range.from.slice(0, 4)}`;
  const top = s.expenseByCategory.filter((x) => x.total > 0).slice(0, 5);
  return [
    `${title}${running ? " so far" : ""}: ${formatAmount(s.current.expense)} spent`,
    ...top.map((x) => `• ${x.name}: ${formatAmount(x.total)}`),
  ].join("\n");
}

export function shareMonth(s: Summary, running: boolean) {
  haptic("tap");
  void sendShare(null, monthText(s, running)).catch(() => haptic("error"));
}
