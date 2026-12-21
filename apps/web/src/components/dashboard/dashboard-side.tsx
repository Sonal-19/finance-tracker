import { Link } from "@tanstack/react-router";
import { Users } from "lucide-react";

import { SectionCard } from "@/components/app/section-card";
import { CategoryIcon } from "@/components/common/category-icon";
import { Progress } from "@/components/common/progress";
import type { useBudgets } from "@/hooks/use-budgets";
import type { useGoals } from "@/hooks/use-goals";
import type { useRecurring } from "@/hooks/use-recurring";
import type { useSplitSummary } from "@/hooks/use-splits";
import { formatAmount, pct, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type Overall = NonNullable<ReturnType<typeof useBudgets>["data"]>["overall"];

/** The dashboard's side column: split balance, this month's budget, the
 * next recurring entries and savings goals. */
export function DashboardSide({
  splitSummary,
  overall,
  upcoming,
  goals,
}: {
  splitSummary: ReturnType<typeof useSplitSummary>;
  overall: Overall | undefined;
  upcoming: NonNullable<ReturnType<typeof useRecurring>["data"]>;
  goals: ReturnType<typeof useGoals>;
}) {
  return (
    <div className="space-y-5 lg:col-span-2">
      <Link
        to="/split"
        className="flex items-center gap-3 rounded-2xl border bg-card p-4 transition-shadow hover:shadow-md"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
          <Users className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Split & share</p>
          <p className="truncate text-xs text-muted-foreground">
            {splitSummary.data &&
            (splitSummary.data.owedToYou > 0 || splitSummary.data.youOwe > 0)
              ? [
                  splitSummary.data.owedToYou > 0 &&
                    `You're owed ${formatAmount(splitSummary.data.owedToYou)}`,
                  splitSummary.data.youOwe > 0 &&
                    `you owe ${formatAmount(splitSummary.data.youOwe)}`,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : "Share bills with friends & family"}
          </p>
        </div>
        <span className="shrink-0 text-sm font-medium text-primary">
          Open →
        </span>
      </Link>

      <SectionCard
        title="Budget"
        action={
          <Link to="/budgets" className="text-sm font-medium text-primary">
            Manage →
          </Link>
        }
      >
        {overall?.budget ? (
          <div className="space-y-2">
            <div className="flex flex-wrap justify-between gap-x-2 text-sm">
              <span className="tabular font-semibold">
                {formatAmount(overall.spent)}
              </span>
              <span className="tabular text-muted-foreground">
                of {formatAmount(overall.budget)}
              </span>
            </div>
            <Progress
              value={overall.spent}
              max={overall.budget}
              className="h-3"
            />
            <p className="text-xs text-muted-foreground">
              {overall.spent <= overall.budget
                ? `${formatAmount(overall.budget - overall.spent)} left this month`
                : `${formatAmount(overall.spent - overall.budget)} over budget`}
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No monthly budget set.{" "}
            <Link to="/budgets" className="text-primary">
              Set one
            </Link>{" "}
            to get alerts.
          </p>
        )}
      </SectionCard>

      {upcoming.length > 0 && (
        <SectionCard
          title="Upcoming"
          action={
            <Link to="/recurring" className="text-sm font-medium text-primary">
              All →
            </Link>
          }
        >
          <ul className="space-y-3">
            {upcoming.map((r) => (
              <li key={r.id} className="flex items-center gap-3">
                <CategoryIcon
                  icon={r.category.icon}
                  color={r.category.color}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {r.note || r.category.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {shortDate(r.nextRunDate)}
                  </p>
                </div>
                <span
                  className={cn(
                    "tabular shrink-0 text-sm font-semibold",
                    r.type === "credit" && "text-income",
                  )}
                >
                  {r.type === "credit" ? "+" : "−"}
                  {formatAmount(r.amount)}
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {(goals.data?.length ?? 0) > 0 && (
        <SectionCard
          title="Savings goals"
          action={
            <Link to="/goals" className="text-sm font-medium text-primary">
              All →
            </Link>
          }
        >
          <ul className="space-y-4">
            {goals.data!.slice(0, 3).map((g) => (
              <li key={g.id} className="space-y-1.5">
                <div className="flex justify-between text-sm">
                  <span className="min-w-0 truncate font-medium">{g.name}</span>
                  <span className="tabular text-muted-foreground">
                    {pct((g.saved / g.target) * 100)}
                  </span>
                </div>
                <Progress value={g.saved} max={g.target} color={g.color} />
              </li>
            ))}
          </ul>
        </SectionCard>
      )}
    </div>
  );
}
