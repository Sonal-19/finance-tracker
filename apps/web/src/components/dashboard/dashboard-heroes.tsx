import { Link } from "@tanstack/react-router";
import { format, getDaysInMonth } from "date-fns";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { formatAmount, formatAmountShort, pct } from "@/lib/format";

const heroClass =
  "relative overflow-hidden rounded-3xl bg-gradient-to-br from-hero to-hero-end p-5 text-white shadow-lg shadow-black/10 sm:p-6";

function HeroDecor() {
  return (
    <>
      <div className="absolute -top-10 -right-10 size-40 rounded-full bg-white/10" />
      <div className="absolute -right-4 -bottom-16 size-40 rounded-full bg-white/5" />
    </>
  );
}

/** The default top card: what this month has cost so far. */
export function SpendingHero({
  expense,
  previous,
  income,
  savingsRate,
  today,
  budget,
}: {
  expense: number;
  previous: number | undefined;
  income: number;
  savingsRate: number | null | undefined;
  today: number;
  budget: number | null;
}) {
  const now = new Date();
  const daysLeft = getDaysInMonth(now) - now.getDate();
  return (
    <div className={heroClass}>
      <HeroDecor />
      <Link to="/reports" className="relative block">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm text-white/80">
            Spent in {format(now, "MMMM")} →
          </p>
          {!!previous && (
            <span
              className="tabular shrink-0 rounded-full bg-white/15 px-2 py-0.5 text-xs font-medium"
              title={`All of last month: ${formatAmount(previous)}`}
            >
              Last month {formatAmountShort(previous)}
            </span>
          )}
        </div>
        <p className="tabular mt-1 break-all text-[1.75rem] leading-tight font-bold sm:text-4xl">
          {formatAmount(expense)}
        </p>
      </Link>
      {budget ? (
        <div className="relative mt-4 space-y-1.5">
          <div className="h-2 overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-white"
              style={{ width: `${Math.min(100, (expense / budget) * 100)}%` }}
            />
          </div>
          <p className="text-xs text-white/80">
            {expense <= budget
              ? `${formatAmount(budget - expense)} left of ${formatAmount(budget)} · ${daysLeft} day${daysLeft === 1 ? "" : "s"} to go`
              : `${formatAmount(expense - budget)} over the ${formatAmount(budget)} budget`}
          </p>
        </div>
      ) : null}
      <div className="relative mt-5 grid grid-cols-3 gap-2 text-sm sm:gap-3">
        <div>
          <p className="text-white/75">Today</p>
          <p className="tabular font-semibold">
            <HeroAmount value={today} />
          </p>
        </div>
        <div>
          <p className="flex items-center gap-1 text-white/75">
            <ArrowDownLeft className="size-3.5" /> Income
          </p>
          <p className="tabular font-semibold">
            <HeroAmount value={income} />
          </p>
        </div>
        <div>
          <p className="text-white/75">Saved</p>
          <p className="tabular font-semibold">{pct(savingsRate)}</p>
        </div>
      </div>
    </div>
  );
}

/** The other top card (Settings → Dashboard): money across payment methods. */
export function BalanceHero({
  balance,
  accountCount,
  income,
  expense,
  savingsRate,
  today,
}: {
  balance: number;
  accountCount: number;
  income: number;
  expense: number;
  savingsRate: number | null | undefined;
  today: number;
}) {
  return (
    <div className={heroClass}>
      <HeroDecor />
      <Link to="/accounts" className="relative block">
        <p className="text-sm text-white/80">
          Total balance
          {accountCount > 0 &&
            ` · ${accountCount} payment method${accountCount > 1 ? "s" : ""}`}{" "}
          →
        </p>
        <p className="tabular mt-1 break-all text-[1.75rem] leading-tight font-bold sm:text-4xl">
          {formatAmount(balance)}
        </p>
      </Link>
      <div className="relative mt-5 grid grid-cols-3 gap-2 text-sm sm:gap-3">
        <div>
          <p className="flex items-center gap-1 text-white/75">
            <ArrowDownLeft className="size-3.5" /> Income
          </p>
          <p className="tabular font-semibold">
            <HeroAmount value={income} />
          </p>
        </div>
        <div>
          <p className="flex items-center gap-1 text-white/75">
            <ArrowUpRight className="size-3.5" /> Spent
          </p>
          <p className="tabular font-semibold">
            <HeroAmount value={expense} />
          </p>
        </div>
        <div>
          <p className="text-white/75">Saved</p>
          <p className="tabular font-semibold">{pct(savingsRate)}</p>
        </div>
      </div>
      <p className="relative mt-3 text-xs text-white/70">
        {format(new Date(), "MMMM yyyy")} · Today spent {formatAmount(today)}
      </p>
    </div>
  );
}

/** Full amount from `sm` up; the compact ₹1.2L form on narrow phones so the
 * three hero columns never overflow. */
function HeroAmount({ value }: { value: number }) {
  return (
    <>
      <span className="sm:hidden" title={formatAmount(value)}>
        {formatAmountShort(value)}
      </span>
      <span className="hidden sm:inline">{formatAmount(value)}</span>
    </>
  );
}
