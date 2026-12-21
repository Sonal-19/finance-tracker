import { Link } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";

import { CategoryIcon } from "@/components/common/category-icon";
import type { useActiveAccounts } from "@/hooks/use-accounts";
import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

export function BudgetAlert({
  name,
  spent,
  budget,
}: {
  name: string;
  spent: number;
  budget: number;
}) {
  const over = spent > budget;
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl border p-3 text-sm",
        over
          ? "border-expense/30 bg-expense/8"
          : "border-warning/30 bg-warning/8",
      )}
    >
      <AlertTriangle
        className={cn(
          "mt-0.5 size-4 shrink-0",
          over ? "text-expense" : "text-warning",
        )}
      />
      <p>
        <b>{name}</b>:{" "}
        {over
          ? `over budget by ${formatAmount(spent - budget)} (${formatAmount(spent)} of ${formatAmount(budget)})`
          : `${Math.round((spent / budget) * 100)}% used — ${formatAmount(budget - spent)} left`}
      </p>
    </div>
  );
}

/** Balance per payment method, scrolling sideways, with the total. */
export function AccountsStrip({
  accounts,
  total,
}: {
  accounts: ReturnType<typeof useActiveAccounts>["list"];
  total: number;
}) {
  return (
    <section className="space-y-2">
      <Link
        to="/accounts"
        className="flex items-baseline justify-between gap-2 text-sm"
      >
        <span className="font-semibold">Payment methods</span>
        <span className="text-muted-foreground">
          Total{" "}
          <span
            className={cn(
              "tabular font-semibold text-foreground",
              total < 0 && "text-expense",
            )}
          >
            {formatAmount(total)}
          </span>{" "}
          →
        </span>
      </Link>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        {accounts.map((a) => (
          <Link
            key={a.id}
            to="/accounts/$accountId"
            params={{ accountId: String(a.id) }}
            className="flex min-w-40 shrink-0 items-center gap-2.5 rounded-2xl border bg-card p-3 active:bg-muted"
          >
            <CategoryIcon icon={a.icon} color={a.color} size="sm" />
            <span className="min-w-0">
              <span className="block truncate text-xs text-muted-foreground">
                {a.name}
              </span>
              <span
                className={cn(
                  "tabular block text-sm font-semibold",
                  a.balance < 0 && "text-expense",
                )}
              >
                {formatAmount(a.balance)}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
