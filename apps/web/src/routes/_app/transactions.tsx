import { dayTotalsByDate } from "$/lib/utils/day-totals";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { ChevronLeft, ChevronRight, Download, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, PageLoader } from "@/components/common/states";
import { FilterSheet } from "@/components/transactions/filter-sheet";
import { PeriodSummary } from "@/components/transactions/period-summary";
import { GroupedTransactions } from "@/components/transactions/transaction-list";
import {
  FilterBar,
  filterChips,
  PeriodBar,
} from "@/components/transactions/transactions-toolbar";
import { Button } from "@/components/ui/button";
import { useAccounts, useEvents } from "@/hooks/use-accounts";
import { useBookScope } from "@/hooks/use-books";
import { useCategories } from "@/hooks/use-categories";
import {
  TXN_PAGE_SIZE,
  type TxnFilters,
  useTransactionsPage,
  useTransactionsSummary,
} from "@/hooks/use-transactions";
import { shortDate, todayStr } from "@/lib/format";
import {
  MAX_CHART_DAYS,
  MODE,
  type Mode,
  periodRange,
  previousSpan,
  spanLabel,
  ymdOf,
} from "@/lib/txn-period";
import { parseTxnSearch, type TxnSearch } from "@/lib/txn-search";
import { useTxnSheet } from "@/stores/txn-sheet-store";

export const Route = createFileRoute("/_app/transactions")({
  validateSearch: parseTxnSearch,
  component: TransactionsPage,
});

function TransactionsPage() {
  const {
    period: periodParam,
    date: dateParam,
    page = 1,
    ...filters
  } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  // Changing the filters or the period starts again from the first page.
  const setSearch = (s: TxnSearch) => navigate({ search: s, replace: true });
  const setFilters = (f: TxnFilters) =>
    setSearch({ ...f, period: periodParam, date: dateParam });
  const [q, setQ] = useState(filters.q ?? "");
  const [filterOpen, setFilterOpen] = useState(false);
  const openNew = useTxnSheet((s) => s.openNew);
  const { data: categories = [] } = useCategories();
  const accounts = useAccounts().data?.accounts ?? [];
  const { data: events = [] } = useEvents();

  // Debounce search typing into the URL.
  useEffect(() => {
    const t = setTimeout(() => {
      if ((filters.q ?? "") !== q)
        setFilters({ ...filters, q: q || undefined });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  // One period (a month unless another is picked) at a time; a from/to range
  // or "all" shows everything that matches instead.
  const today = todayStr();
  const ranged = !!(filters.from || filters.to);
  const view = periodParam ?? "month";
  const mode = ranged || view === "all" ? null : view;
  const span = mode ? periodRange(mode, dateParam ?? today) : null;
  const current = !!span && span.from <= today && today <= span.to;
  const rangeLabel =
    filters.from === filters.to && filters.from
      ? shortDate(filters.from)
      : `${filters.from ? shortDate(filters.from) : "…"} – ${filters.to ? shortDate(filters.to) : "…"}`;
  const periodLabel = ranged
    ? rangeLabel
    : mode && span
      ? spanLabel(mode, span, today)
      : "All time";
  const period: { from?: string; to?: string } = ranged
    ? { from: filters.from, to: filters.to }
    : (span ?? {});
  const previous = mode && span ? previousSpan(mode, span, today) : undefined;
  // A year gets a bar per month, anything shorter a bar per day.
  const chart =
    mode === "year" && span
      ? { ...span, unit: "month" as const }
      : period.from &&
          period.to &&
          period.from < period.to &&
          differenceInCalendarDays(parseISO(period.to), parseISO(period.from)) <
            MAX_CHART_DAYS
        ? { from: period.from, to: period.to, unit: "day" as const }
        : null;

  const top = useRef<HTMLDivElement>(null);
  const toTop = () => top.current?.scrollIntoView({ block: "start" });
  /** Shows the `v` that `date` falls in (today's when left out). */
  const showPeriod = (v: Mode | "all", date?: string) => {
    const r = v !== "all" && date ? periodRange(v, date) : null;
    setSearch({
      ...filters,
      from: undefined,
      to: undefined,
      period: v === "month" ? undefined : v,
      date: r && !(r.from <= today && today <= r.to) ? r.from : undefined,
    });
    toTop();
  };
  const stepped = (n: number) =>
    mode && span ? ymdOf(MODE[mode].step(parseISO(span.from), n)) : today;
  const steppedLabel = (n: number) =>
    mode ? spanLabel(mode, periodRange(mode, stepped(n)), today) : "";

  // The header's book switcher narrows the list; it isn't part of the URL.
  const { bookId } = useBookScope();
  const scoped = { ...filters, ...period, bookId };
  const query = useTransactionsPage(scoped, page);
  const summary = useTransactionsSummary(
    scoped,
    previous && { from: previous.from, to: previous.to },
  );
  const items = query.data?.items ?? [];
  const count = query.data?.totals.count ?? 0;
  const pageCount = Math.max(1, Math.ceil(count / TXN_PAGE_SIZE));
  const showPage = (n: number) => {
    setSearch({
      ...filters,
      period: periodParam,
      date: dateParam,
      page: n > 1 ? n : undefined,
    });
    toTop();
  };
  // A page that no longer exists (entries deleted, stale link) falls back to the last one.
  useEffect(() => {
    if (query.data && !query.isPlaceholderData && page > pageCount)
      showPage(pageCount);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.data, query.isPlaceholderData, page, pageCount]);

  const selectedCats = filters.categoryIds?.split(",").map(Number) ?? [];
  const toggleCategory = (id: number) =>
    setFilters({
      ...filters,
      categoryIds:
        (selectedCats.includes(id)
          ? selectedCats.filter((x) => x !== id)
          : [...selectedCats, id]
        ).join(",") || undefined,
    });
  const chips = filterChips(
    { filters, setFilters, selectedCats, toggleCategory, rangeLabel, ranged },
    categories,
    accounts,
    events,
  );

  const exportUrl = `/api/transactions/export.csv?${new URLSearchParams(
    Object.entries(scoped)
      .filter(([, v]) => v !== undefined && v !== "")
      .map(([k, v]) => [k, String(v)]),
  ).toString()}`;

  return (
    <div ref={top} className="scroll-mt-16">
      <PageHeader
        title="Transactions"
        description="Every credit and debit, one period at a time."
        actions={
          <>
            <Button variant="outline" asChild>
              <a href={exportUrl} download>
                <Download />{" "}
                <span className="hidden sm:inline">Export CSV</span>
              </a>
            </Button>
            <Button onClick={() => openNew()} className="hidden md:inline-flex">
              <Plus /> Add
            </Button>
          </>
        }
      />

      <PeriodBar
        mode={mode}
        ranged={ranged}
        current={current}
        span={span}
        periodLabel={periodLabel}
        showPeriod={showPeriod}
        stepped={stepped}
      />

      <FilterBar
        q={q}
        setQ={setQ}
        filters={filters}
        setFilters={setFilters}
        chips={chips}
        onOpenFilters={() => setFilterOpen(true)}
        periodLabel={periodLabel}
        mode={mode}
        showPeriod={showPeriod}
      />

      {summary.data && (
        <PeriodSummary
          summary={summary.data}
          type={filters.type}
          chart={chart}
          compareLabel={previous?.label}
          selectedCategoryIds={selectedCats}
          onPickBar={(key) =>
            chart?.unit === "month"
              ? showPeriod("month", `${key}-01`)
              : showPeriod("day", key)
          }
          onToggleCategory={toggleCategory}
        />
      )}

      {query.isLoading ? (
        <PageLoader />
      ) : query.error && !query.data ? (
        <ErrorState error={query.error} />
      ) : items.length === 0 ? (
        <EmptyState title="No transactions found">
          {chips.length || filters.q
            ? "Try changing the filters."
            : mode
              ? "Nothing recorded in this period. Tap + to add an income or expense."
              : "Tap + to add your first income or expense."}
        </EmptyState>
      ) : (
        <GroupedTransactions
          items={items}
          dayTotals={dayTotalsByDate([query.data])}
        />
      )}

      {pageCount > 1 && (
        <nav
          aria-label="Pages"
          className="mt-4 flex items-center justify-between gap-2"
        >
          <Button
            variant="outline"
            disabled={page <= 1}
            onClick={() => showPage(page - 1)}
          >
            <ChevronLeft /> Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {Math.min(page, pageCount)} of {pageCount}
          </span>
          <Button
            variant="outline"
            disabled={page >= pageCount}
            onClick={() => showPage(page + 1)}
          >
            Next <ChevronRight />
          </Button>
        </nav>
      )}
      {mode && span && (
        <div className="mt-4 flex justify-between gap-2">
          <Button variant="ghost" onClick={() => showPeriod(mode, stepped(-1))}>
            <ChevronLeft /> {steppedLabel(-1)}
          </Button>
          {span.to < today && (
            <Button
              variant="ghost"
              onClick={() => showPeriod(mode, stepped(1))}
            >
              {steppedLabel(1)} <ChevronRight />
            </Button>
          )}
        </div>
      )}

      <FilterSheet
        open={filterOpen}
        onOpenChange={setFilterOpen}
        filters={filters}
        onApply={(f) => {
          setFilters({ ...f, q: filters.q });
          setFilterOpen(false);
        }}
      />
    </div>
  );
}
