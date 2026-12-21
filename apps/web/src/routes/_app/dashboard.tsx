import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowDownLeft,
  ArrowUpRight,
  PiggyBank,
  Plus,
  Wallet,
} from "lucide-react";

import { InstallCard } from "@/components/app/install-app";
import { SectionCard } from "@/components/app/section-card";
import { StatCard } from "@/components/app/stat-card";
import { CategoryDonut } from "@/components/charts/category-donut";
import { IncomeExpenseChart } from "@/components/charts/income-expense-chart";
import { CategoryIcon } from "@/components/common/category-icon";
import { EmptyState, PageLoader } from "@/components/common/states";
import {
  BalanceHero,
  SpendingHero,
} from "@/components/dashboard/dashboard-heroes";
import {
  AccountsStrip,
  BudgetAlert,
} from "@/components/dashboard/dashboard-parts";
import { DashboardSide } from "@/components/dashboard/dashboard-side";
import { SeasonScene } from "@/components/season-scene";
import { TransactionRow } from "@/components/transactions/transaction-list";
import { Button } from "@/components/ui/button";
import { useActiveAccounts, useActiveEvent } from "@/hooks/use-accounts";
import { useBookScope } from "@/hooks/use-books";
import { useBudgets } from "@/hooks/use-budgets";
import { useGoals } from "@/hooks/use-goals";
import { useRecurring } from "@/hooks/use-recurring";
import { useBalance, useSummary } from "@/hooks/use-reports";
import { useSplitSummary } from "@/hooks/use-splits";
import { useTransactions } from "@/hooks/use-transactions";
import { useUserConfig } from "@/hooks/use-user-config";
import { formatAmount, todayStr } from "@/lib/format";
import { useTxnSheet } from "@/stores/txn-sheet-store";

export const Route = createFileRoute("/_app/dashboard")({
  component: Dashboard,
});

function Dashboard() {
  const today = todayStr();
  const { bookId } = useBookScope();
  const month = useSummary({ period: "month", date: today, bookId });
  const todaySummary = useSummary({ period: "day", date: today, bookId });
  const balance = useBalance();
  const budgets = useBudgets(undefined, bookId);
  const recent = useTransactions({ bookId });
  const recurring = useRecurring();
  const goals = useGoals();
  const splitSummary = useSplitSummary();
  const accounts = useActiveAccounts();
  const activeEvent = useActiveEvent();
  const openNew = useTxnSheet((s) => s.openNew);
  const layout = useUserConfig().data?.DASHBOARD;
  const hero = layout?.HERO ?? "spending";
  const accountsAt = layout?.ACCOUNTS ?? "bottom";

  if (month.isLoading) return <PageLoader />;
  const m = month.data;
  const b = budgets.data;
  const overall = b?.overall;
  const alerts = [
    ...(overall?.budget
      ? [
          {
            name: "Overall monthly budget",
            spent: overall.spent,
            budget: overall.budget,
          },
        ]
      : []),
    ...(b?.categories ?? []).map((c) => ({
      name: c.category.name,
      spent: c.spent,
      budget: c.amount,
    })),
  ]
    .filter((a) => a.spent / a.budget >= 0.8)
    .sort((x, y) => y.spent / y.budget - x.spent / x.budget);
  const recentItems = recent.data?.pages[0]?.items.slice(0, 6) ?? [];
  const upcoming = (recurring.data ?? [])
    .filter((r) => r.status === "active")
    .slice(0, 4);
  const accountsStrip = accounts.list.length > 0 && (
    <AccountsStrip
      accounts={accounts.list}
      total={balance.data?.balance ?? 0}
    />
  );

  return (
    <div className="space-y-5">
      <SeasonScene />
      <InstallCard />
      <div className="hidden justify-end gap-2 md:flex">
        <Button variant="outline" onClick={() => openNew("credit")}>
          <ArrowDownLeft className="text-income" /> Add income
        </Button>
        <Button onClick={() => openNew("debit")}>
          <Plus /> Add expense
        </Button>
      </div>

      {hero === "balance" ? (
        <BalanceHero
          balance={balance.data?.balance ?? 0}
          accountCount={accounts.list.length}
          income={m?.current.income ?? 0}
          expense={m?.current.expense ?? 0}
          savingsRate={m?.savingsRate}
          today={todaySummary.data?.current.expense ?? 0}
        />
      ) : (
        <SpendingHero
          expense={m?.current.expense ?? 0}
          previous={m?.previous.expense}
          income={m?.current.income ?? 0}
          savingsRate={m?.savingsRate}
          today={todaySummary.data?.current.expense ?? 0}
          budget={overall?.budget ?? null}
        />
      )}

      {accountsAt === "top" && accountsStrip}

      {/* Live event: new transactions are auto-tagged */}
      {activeEvent && (
        <Link
          to="/events/$eventId"
          params={{ eventId: String(activeEvent.id) }}
          className="flex items-center gap-3 rounded-2xl border-2 p-3"
          style={{
            borderColor: `${activeEvent.color}66`,
            backgroundColor: `${activeEvent.color}14`,
          }}
        >
          <CategoryIcon icon={activeEvent.icon} color={activeEvent.color} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">
              {activeEvent.name} is live
            </p>
            <p className="truncate text-xs text-muted-foreground">
              New expenses are tagged to it · spent{" "}
              {formatAmount(activeEvent.spent)}
              {activeEvent.budget
                ? ` of ${formatAmount(activeEvent.budget)}`
                : ""}
            </p>
          </div>
          <span className="shrink-0 text-sm font-medium text-primary">
            Open →
          </span>
        </Link>
      )}

      {/* Budget alerts (most urgent first, capped so they don't bury the page) */}
      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.slice(0, 2).map((a) => (
            <BudgetAlert key={a.name} {...a} />
          ))}
          {alerts.length > 2 && (
            <Link
              to="/budgets"
              className="block text-center text-sm font-medium text-primary"
            >
              +{alerts.length - 2} more budget warning
              {alerts.length > 3 ? "s" : ""} →
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Income"
          value={m?.current.income ?? 0}
          previous={m?.previous.income}
          tone="income"
          icon={<ArrowDownLeft />}
        />
        <StatCard
          label="Expense"
          value={m?.current.expense ?? 0}
          previous={m?.previous.expense}
          tone="expense"
          icon={<ArrowUpRight />}
          goodWhenUp={false}
        />
        <StatCard
          label="Net savings"
          value={m?.current.net ?? 0}
          previous={m?.previous.net}
          icon={<PiggyBank />}
        />
        <StatCard
          label="Avg. daily spend"
          value={m?.avgDailyExpense ?? 0}
          icon={<Wallet />}
          goodWhenUp={false}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-5 lg:items-start">
        <SectionCard
          className="lg:col-span-3"
          title="This month"
          action={
            <Link to="/reports" className="text-sm font-medium text-primary">
              Reports →
            </Link>
          }
        >
          {m && <IncomeExpenseChart data={m} height={220} />}
        </SectionCard>
        <SectionCard className="lg:col-span-2" title="Where money went">
          <CategoryDonut rows={m?.expenseByCategory ?? []} compact />
        </SectionCard>
      </div>

      <div className="grid gap-5 lg:grid-cols-5 lg:items-start">
        <SectionCard
          className="overflow-hidden p-0 sm:p-0 lg:col-span-3"
          title={
            <span className="block px-4 pt-4 sm:px-5 sm:pt-5">
              Recent transactions
            </span>
          }
          action={
            <Link
              to="/transactions"
              className="px-4 pt-4 text-sm font-medium text-primary sm:px-5 sm:pt-5"
            >
              See all →
            </Link>
          }
        >
          {recentItems.length ? (
            <div className="-mt-1 divide-y">
              {recentItems.map((t) => (
                <TransactionRow key={t.id} t={t} showDate />
              ))}
            </div>
          ) : (
            <EmptyState className="m-4" title="No transactions yet">
              <Button className="mt-3" onClick={() => openNew()}>
                <Plus /> Add your first one
              </Button>
            </EmptyState>
          )}
        </SectionCard>

        <DashboardSide
          splitSummary={splitSummary}
          overall={overall}
          upcoming={upcoming}
          goals={goals}
        />
      </div>

      {accountsAt === "bottom" && accountsStrip}
    </div>
  );
}
