import { createFileRoute } from "@tanstack/react-router";
import { differenceInCalendarMonths, parseISO } from "date-fns";
import { Minus, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { CategoryIcon } from "@/components/common/category-icon";
import { confirm } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, PageLoader } from "@/components/common/states";
import {
  ContributionSheet,
  type ContributionTarget,
  GoalSheet,
} from "@/components/goals/goal-sheets";
import { Button } from "@/components/ui/button";
import { type Goal, useDeleteGoal, useGoals } from "@/hooks/use-finance";
import { formatAmount, shortDate, ymd } from "@/lib/format";

export const Route = createFileRoute("/_app/goals")({
  component: GoalsPage,
});

function Ring({ ratio, color }: { ratio: number; color: string }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 80 80" className="size-20 -rotate-90" aria-hidden>
      <circle
        cx="40"
        cy="40"
        r={r}
        fill="none"
        stroke="var(--muted)"
        strokeWidth="8"
      />
      <circle
        cx="40"
        cy="40"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - Math.min(1, ratio))}
        className="transition-all duration-700"
      />
    </svg>
  );
}

function GoalsPage() {
  const { data, isLoading } = useGoals();
  const del = useDeleteGoal();
  const [editing, setEditing] = useState<Goal | "new" | null>(null);
  const [contrib, setContrib] = useState<ContributionTarget | null>(null);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Savings goals"
        description="Put money aside for the things that matter."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus /> New goal
          </Button>
        }
      />
      {isLoading ? (
        <PageLoader />
      ) : !data?.length ? (
        <EmptyState title="No goals yet">
          Create one for an emergency fund, a trip or a new phone.
        </EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((g) => {
            const ratio = g.saved / g.target;
            const left = Math.max(0, g.target - g.saved);
            const monthsLeft = g.targetDate
              ? differenceInCalendarMonths(
                  parseISO(ymd(g.targetDate)),
                  new Date(),
                )
              : null;
            return (
              <div key={g.id} className="rounded-2xl border bg-card p-4">
                <div className="flex items-start gap-4">
                  <div className="relative">
                    <Ring ratio={ratio} color={g.color} />
                    <span className="absolute inset-0 grid place-items-center text-sm font-bold">
                      {Math.round(ratio * 100)}%
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <CategoryIcon icon={g.icon} color={g.color} size="sm" />
                      <p className="truncate font-semibold">{g.name}</p>
                    </div>
                    <p className="tabular mt-2 text-lg font-bold">
                      {formatAmount(g.saved)}
                    </p>
                    <p className="tabular text-xs text-muted-foreground">
                      of {formatAmount(g.target)}
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  {ratio >= 1
                    ? "🎉 Goal reached!"
                    : `${formatAmount(left)} to go${g.targetDate ? ` · by ${shortDate(g.targetDate)}` : ""}${monthsLeft && monthsLeft > 0 ? ` · ~${formatAmount(left / monthsLeft)}/month` : ""}`}
                </p>
                <div className="mt-4 flex gap-2">
                  <Button
                    size="sm"
                    className="flex-1 h-10 md:h-8"
                    onClick={() => setContrib({ goal: g, mode: "add" })}
                  >
                    <Plus /> Add money
                  </Button>
                  <Button
                    size="icon"
                    variant="outline"
                    aria-label="Withdraw"
                    onClick={() => setContrib({ goal: g, mode: "withdraw" })}
                  >
                    <Minus />
                  </Button>
                  <Button
                    size="icon"
                    variant="outline"
                    aria-label="Edit goal"
                    onClick={() => setEditing(g)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    size="icon"
                    variant="outline"
                    aria-label="Delete goal"
                    onClick={async () => {
                      if (
                        await confirm({
                          title: `Delete "${g.name}"?`,
                          description: "Its saved history will be removed too.",
                          confirmText: "Delete",
                          destructive: true,
                        })
                      )
                        del.mutate(g.id);
                    }}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <GoalSheet value={editing} onClose={() => setEditing(null)} />
      <ContributionSheet value={contrib} onClose={() => setContrib(null)} />
    </div>
  );
}
