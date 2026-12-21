import { useEffect, useState } from "react";

import { CategoryIcon } from "@/components/common/category-icon";
import { DateInput } from "@/components/common/date-input";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useAccounts, useEvents } from "@/hooks/use-accounts";
import { useCategories } from "@/hooks/use-categories";
import type { TxnFilters } from "@/hooks/use-transactions";
import { cn } from "@/lib/utils";

export function FilterSheet({
  open,
  onOpenChange,
  filters,
  onApply,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  filters: TxnFilters;
  onApply: (f: TxnFilters) => void;
}) {
  const { data: categories = [] } = useCategories();
  const accounts = useAccounts().data?.accounts ?? [];
  const { data: events = [] } = useEvents();
  const [draft, setDraft] = useState<TxnFilters>(filters);
  // Only on opening: `filters` is a fresh object on every render of the page.
  useEffect(() => {
    if (open) setDraft(filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const selected = new Set(draft.categoryIds?.split(",").map(Number) ?? []);
  const toggleCat = (id: number) => {
    const next = new Set(selected);
    next.has(id) ? next.delete(id) : next.add(id);
    setDraft({ ...draft, categoryIds: [...next].join(",") || undefined });
  };
  const visibleCats = categories.filter(
    (c) => !draft.type || c.type === draft.type,
  );

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Filter transactions"
    >
      <div className="space-y-5">
        <div className="space-y-2">
          <Label>Date range</Label>
          <div className="grid grid-cols-2 gap-2">
            <DateInput
              aria-label="From"
              value={draft.from ?? ""}
              onChange={(v) => setDraft({ ...draft, from: v || undefined })}
            />
            <DateInput
              aria-label="To"
              value={draft.to ?? ""}
              onChange={(v) => setDraft({ ...draft, to: v || undefined })}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label>Payment method</Label>
          <div className="flex flex-wrap gap-2">
            {accounts.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    accountId: draft.accountId === a.id ? undefined : a.id,
                  })
                }
                className={cn(
                  "flex items-center gap-1.5 rounded-full border py-1 pr-3 pl-1 text-sm",
                  draft.accountId === a.id &&
                    "border-primary bg-primary text-primary-foreground",
                )}
              >
                <CategoryIcon
                  icon={a.icon}
                  color={a.color}
                  className="size-6 [&_svg]:size-3.5"
                />
                {a.name}
              </button>
            ))}
          </div>
        </div>
        {events.length > 0 && (
          <div className="space-y-2">
            <Label>Event</Label>
            <div className="flex flex-wrap gap-2">
              {[{ id: 0, name: "Not in any event" }, ...events].map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      eventId: draft.eventId === e.id ? undefined : e.id,
                    })
                  }
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-sm",
                    draft.eventId === e.id &&
                      "border-primary bg-primary text-primary-foreground",
                  )}
                >
                  {e.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="space-y-2">
          <Label>Categories</Label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {visibleCats.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => toggleCat(c.id)}
                className={cn(
                  "flex items-center gap-2 rounded-xl border p-2 text-left text-sm",
                  selected.has(c.id) && "border-ring bg-accent",
                )}
              >
                <CategoryIcon icon={c.icon} color={c.color} size="sm" />
                <span className="truncate">{c.name}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => onApply({})}
          >
            Reset
          </Button>
          <Button className="flex-1" onClick={() => onApply(draft)}>
            Apply filters
          </Button>
        </div>
      </div>
    </ResponsiveSheet>
  );
}
