import { createFileRoute } from "@tanstack/react-router";
import { addMonths, format, parseISO } from "date-fns";
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { SectionCard } from "@/components/app/section-card";
import {
  type BudgetTarget,
  CategoryBudgetSheet,
  OverallBudgetSheet,
} from "@/components/budgets/budget-sheets";
import { ActionRow } from "@/components/common/action-row";
import { CategoryIcon } from "@/components/common/category-icon";
import { confirm } from "@/components/common/confirm-dialog";
import { PageHeader } from "@/components/common/page-header";
import { Progress } from "@/components/common/progress";
import { EmptyState, PageLoader } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useBookScope } from "@/hooks/use-books";
import { useBudgets, useDeleteBudget } from "@/hooks/use-budgets";
import { formatAmount } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/budgets")({
  component: BudgetsPage,
});

function BudgetsPage() {
  const [month, setMonth] = useState(() => format(new Date(), "yyyy-MM"));
  const { bookId } = useBookScope();
  const { data, isLoading } = useBudgets(month, bookId);
  const { user } = useAuth();
  const del = useDeleteBudget();
  const [editing, setEditing] = useState<BudgetTarget | null>(null);
  const [overallOpen, setOverallOpen] = useState(false);
  const first = parseISO(`${month}-01`);

  const overall = data?.overall;
  return (
    <div className="space-y-5">
      <PageHeader
        title="Budgets"
        description="Monthly spending limits. We warn you at 80% and 100%."
        actions={
          <Button onClick={() => setEditing({})}>
            <Plus /> Category budget
          </Button>
        }
      />
      <div className="flex items-center justify-between rounded-xl border bg-card p-1 sm:inline-flex">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Previous month"
          onClick={() => setMonth(format(addMonths(first, -1), "yyyy-MM"))}
        >
          <ChevronLeft />
        </Button>
        <span className="min-w-36 text-center text-sm font-semibold">
          {format(first, "MMMM yyyy")}
        </span>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Next month"
          onClick={() => setMonth(format(addMonths(first, 1), "yyyy-MM"))}
        >
          <ChevronRight />
        </Button>
      </div>

      {isLoading || !data ? (
        <PageLoader />
      ) : (
        <>
          <SectionCard
            title="Overall monthly budget"
            action={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setOverallOpen(true)}
              >
                <Pencil /> {overall?.budget ? "Edit" : "Set"}
              </Button>
            }
          >
            {overall?.budget ? (
              <BudgetBar spent={overall.spent} budget={overall.budget} large />
            ) : (
              <p className="text-sm text-muted-foreground">
                You've spent{" "}
                <b className="text-foreground">
                  {formatAmount(overall?.spent ?? 0)}
                </b>{" "}
                this month. Set an overall limit to track it.
              </p>
            )}
          </SectionCard>

          {data.categories.length === 0 ? (
            <EmptyState title="No category budgets yet">
              Add limits for categories like Food, Shopping or Travel.
            </EmptyState>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {data.categories
                .slice()
                .sort((a, b) => b.spent / b.amount - a.spent / a.amount)
                .map((b) => {
                  const edit = () =>
                    setEditing({ categoryId: b.category.id, amount: b.amount });
                  const remove = async () => {
                    if (
                      await confirm({
                        title: `Remove ${b.category.name} budget?`,
                        confirmText: "Remove",
                        destructive: true,
                      })
                    )
                      del.mutate(b.id);
                  };
                  return (
                    <ActionRow
                      key={b.id}
                      title={`${b.category.name} budget`}
                      description={`${formatAmount(b.spent)} of ${formatAmount(b.amount)}`}
                      className="rounded-2xl border bg-card"
                      actions={[
                        {
                          label: "Edit",
                          icon: Pencil,
                          tone: "primary",
                          swipe: true,
                          onSelect: edit,
                        },
                        {
                          label: "Remove",
                          icon: Trash2,
                          tone: "destructive",
                          swipe: true,
                          onSelect: () => void remove(),
                        },
                      ]}
                    >
                      <div className="p-4">
                        <div className="mb-3 flex items-center gap-3">
                          <CategoryIcon
                            icon={b.category.icon}
                            color={b.category.color}
                          />
                          <p className="flex-1 font-medium">
                            {b.category.name}
                          </p>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="swipe-inline"
                            aria-label="Edit budget"
                            onClick={edit}
                          >
                            <Pencil />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="swipe-inline"
                            aria-label="Remove budget"
                            onClick={() => void remove()}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                        <BudgetBar spent={b.spent} budget={b.amount} />
                      </div>
                    </ActionRow>
                  );
                })}
            </div>
          )}
        </>
      )}

      <CategoryBudgetSheet
        value={editing}
        onClose={() => setEditing(null)}
        taken={data?.categories.map((c) => c.category.id) ?? []}
      />
      <OverallBudgetSheet
        open={overallOpen}
        onOpenChange={setOverallOpen}
        current={user?.monthlyBudget ?? null}
      />
    </div>
  );
}

function BudgetBar({
  spent,
  budget,
  large,
}: {
  spent: number;
  budget: number;
  large?: boolean;
}) {
  const ratio = spent / budget;
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between text-sm">
        <span className={cn("tabular font-semibold", large && "text-xl")}>
          {formatAmount(spent)}
        </span>
        <span className="tabular text-muted-foreground">
          of {formatAmount(budget)}
        </span>
      </div>
      <Progress
        value={spent}
        max={budget}
        className={large ? "h-3" : undefined}
      />
      <p
        className={cn(
          "text-xs",
          ratio > 1
            ? "text-expense"
            : ratio >= 0.8
              ? "text-warning"
              : "text-muted-foreground",
        )}
      >
        {ratio > 1
          ? `Over by ${formatAmount(spent - budget)}`
          : `${formatAmount(budget - spent)} left · ${Math.round(ratio * 100)}% used`}
      </p>
    </div>
  );
}
