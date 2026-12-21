import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Filter,
  Search as SearchIcon,
  Undo2,
  X,
} from "lucide-react";

import { Segmented } from "@/components/common/segmented";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import type { TxnFilters } from "@/hooks/use-transactions";
import { MODE, type Mode, MODES } from "@/lib/txn-period";

/** Previous / next period, how much is shown at once, and back to today. */
export function PeriodBar({
  mode,
  ranged,
  current,
  span,
  periodLabel,
  showPeriod,
  stepped,
}: {
  mode: Mode | null;
  ranged: boolean;
  current: boolean;
  span: { from: string; to: string } | null;
  periodLabel: string;
  showPeriod: (v: Mode | "all", date?: string) => void;
  stepped: (n: number) => string;
}) {
  return (
    <div className="mb-3 flex items-center gap-2">
      <div className="flex min-w-0 flex-1 items-center justify-between gap-1 rounded-xl border bg-card p-1 sm:flex-none sm:gap-2">
        <Button
          variant="ghost"
          size="icon"
          disabled={!mode}
          onClick={() => mode && showPeriod(mode, stepped(-1))}
          aria-label="Previous period"
        >
          <ChevronLeft />
        </Button>
        <span className="min-w-0 truncate text-center text-sm font-semibold sm:min-w-40">
          {periodLabel}
        </span>
        <Button
          variant="ghost"
          size="icon"
          disabled={!mode}
          onClick={() => mode && showPeriod(mode, stepped(1))}
          aria-label="Next period"
        >
          <ChevronRight />
        </Button>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            className="shrink-0 gap-1"
            aria-label="Change how much is shown at once"
          >
            {mode ? (
              <>
                <span className="sm:hidden">{MODE[mode].short}</span>
                <span className="hidden sm:inline">{MODE[mode].label}</span>
              </>
            ) : ranged ? (
              "Range"
            ) : (
              "All time"
            )}
            <ChevronDown className="text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuRadioGroup
            value={mode ?? (ranged ? "" : "all")}
            onValueChange={(v) =>
              // Stay on the period being looked at unless it's the current one.
              showPeriod(
                v as Mode | "all",
                current || !span ? undefined : span.from,
              )
            }
          >
            {MODES.map((m) => (
              <DropdownMenuRadioItem key={m} value={m}>
                {MODE[m].label}
              </DropdownMenuRadioItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuRadioItem value="all">All time</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {!current && (
        <Button
          variant="ghost"
          className="shrink-0 max-sm:size-9 max-sm:px-0"
          onClick={() => showPeriod(mode ?? "month")}
          aria-label={MODE[mode ?? "month"].current}
        >
          <Undo2 className="sm:hidden" />
          <span className="hidden sm:inline">
            {MODE[mode ?? "month"].current}
          </span>
        </Button>
      )}
    </div>
  );
}

export type Chip = { label: string; clear: () => void };

/** One removable chip per active filter. */
export function filterChips(
  {
    filters,
    setFilters,
    selectedCats,
    toggleCategory,
    rangeLabel,
    ranged,
  }: {
    filters: TxnFilters;
    setFilters: (f: TxnFilters) => void;
    selectedCats: number[];
    toggleCategory: (id: number) => void;
    rangeLabel: string;
    ranged: boolean;
  },
  categories: { id: number; name: string }[],
  accounts: { id: number; name: string }[],
  events: { id: number; name: string }[],
) {
  const chips: Chip[] = [];
  if (filters.type)
    chips.push({
      label: filters.type === "credit" ? "Income" : "Expense",
      clear: () => setFilters({ ...filters, type: undefined }),
    });
  for (const id of selectedCats) {
    const c = categories.find((x) => x.id === id);
    if (c) chips.push({ label: c.name, clear: () => toggleCategory(id) });
  }
  if (filters.accountId)
    chips.push({
      label:
        accounts.find((a) => a.id === filters.accountId)?.name ??
        "Payment method",
      clear: () => setFilters({ ...filters, accountId: undefined }),
    });
  if (filters.eventId !== undefined)
    chips.push({
      label:
        filters.eventId === 0
          ? "No event"
          : (events.find((e) => e.id === filters.eventId)?.name ?? "Event"),
      clear: () => setFilters({ ...filters, eventId: undefined }),
    });
  if (ranged)
    chips.push({
      label: rangeLabel,
      clear: () => setFilters({ ...filters, from: undefined, to: undefined }),
    });
  return chips;
}

/** Search, expense/income switch and the active filters (sticky on phones). */
export function FilterBar({
  q,
  setQ,
  filters,
  setFilters,
  chips,
  onOpenFilters,
  periodLabel,
  mode,
  showPeriod,
}: {
  q: string;
  setQ: (q: string) => void;
  filters: TxnFilters;
  setFilters: (f: TxnFilters) => void;
  chips: Chip[];
  onOpenFilters: () => void;
  periodLabel: string;
  mode: Mode | null;
  showPeriod: (v: Mode | "all", date?: string) => void;
}) {
  return (
    <div className="sticky top-14 z-20 -mx-4 space-y-3 bg-background/90 px-4 pb-3 backdrop-blur md:static md:mx-0 md:bg-transparent md:px-0 md:backdrop-blur-none">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search notes or categories"
            className="pl-9"
            aria-label="Search transactions"
            data-search-input
          />
        </div>
        <Button
          variant="outline"
          size="icon"
          className="relative size-11 md:size-9"
          onClick={onOpenFilters}
          aria-label="Filters"
        >
          <Filter />
          {chips.length > 0 && (
            <span className="absolute -top-1 -right-1 grid size-4.5 place-items-center rounded-full bg-primary text-[10px] text-primary-foreground">
              {chips.length}
            </span>
          )}
        </Button>
      </div>
      <Segmented
        size="sm"
        value={filters.type ?? "all"}
        onChange={(v) =>
          setFilters({ ...filters, type: v === "all" ? undefined : v })
        }
        options={[
          { value: "all", label: "All" },
          { value: "debit", label: "Expenses" },
          { value: "credit", label: "Income" },
        ]}
      />
      {chips.length > 0 && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {chips.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={c.clear}
              className="flex shrink-0 items-center gap-1 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground"
            >
              {c.label} <X className="size-3" />
            </button>
          ))}
          <button
            type="button"
            className="shrink-0 px-2 text-xs text-muted-foreground underline"
            onClick={() => {
              setQ("");
              setFilters({});
            }}
          >
            Clear all
          </button>
        </div>
      )}
      {filters.q && mode && (
        <p className="text-xs text-muted-foreground">
          Searching in {periodLabel}.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => showPeriod("all")}
          >
            Search all time
          </button>
        </p>
      )}
    </div>
  );
}
