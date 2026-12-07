import { format, parseISO } from "date-fns";
import { FileText, Image as ImageIcon, X } from "lucide-react";
import { useState } from "react";
import { CategoryIcon } from "@/components/common/category-icon";
import { Button } from "@/components/ui/button";
import type { PublicShare } from "@/hooks/use-shares";
import { dayLabel, formatAmount, formatSignedAmount, ymd } from "@/lib/format";
import { cn } from "@/lib/utils";

// The parts of a shared book's page (`/s/$token`).

export type PeriodCategory =
  PublicShare["months"][number]["categories"][number];

/** Every month's spending added up per category, biggest first. */
export function periodCategories(months: PublicShare["months"]) {
  const byId = new Map<number, PeriodCategory>();
  for (const m of months)
    for (const c of m.categories) {
      const prev = byId.get(c.categoryId);
      byId.set(
        c.categoryId,
        prev
          ? {
              ...prev,
              amount: prev.amount + c.amount,
              count: prev.count + c.count,
            }
          : { ...c },
      );
    }
  return [...byId.values()].sort((a, b) => b.amount - a.amount);
}

/** Pick one or more categories to see only those entries. */
export function CategoryFilter({
  categories,
  picked,
  onToggle,
  onClear,
}: {
  categories: PeriodCategory[];
  picked: ReadonlySet<number>;
  onToggle: (id: number) => void;
  onClear: () => void;
}) {
  const chip =
    "inline-flex max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border py-1 pr-3 pl-1 text-sm transition";
  return (
    <section className="space-y-2 print:hidden">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Categories</h2>
        {picked.size > 0 && (
          <Button variant="ghost" size="sm" onClick={onClear}>
            <X /> Clear
          </Button>
        )}
      </div>
      {/* One swipeable row on phones, wrapped on wider screens. */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 sm:pb-0">
        <button
          type="button"
          aria-pressed={picked.size === 0}
          onClick={onClear}
          className={cn(
            chip,
            "pl-3",
            picked.size === 0
              ? "border-primary bg-primary text-primary-foreground"
              : "bg-card hover:bg-muted",
          )}
        >
          All
        </button>
        {categories.map((c) => {
          const on = picked.has(c.categoryId);
          return (
            <button
              key={c.categoryId}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(c.categoryId)}
              className={cn(
                chip,
                on
                  ? "border-primary bg-accent text-accent-foreground"
                  : "bg-card hover:bg-muted",
              )}
            >
              <CategoryIcon icon={c.icon} color={c.color} size="sm" />
              <span className="truncate">{c.name}</span>
              <span className="tabular shrink-0 text-xs opacity-70">
                {formatAmount(c.amount)}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function groupByDay(items: PublicShare["items"]) {
  const days: { date: string; items: PublicShare["items"] }[] = [];
  for (const t of items) {
    const d = ymd(t.date);
    const last = days[days.length - 1];
    if (last?.date === d) last.items.push(t);
    else days.push({ date: d, items: [t] });
  }
  return days;
}

export type MonthSection = PublicShare["months"][number] & {
  days: ReturnType<typeof groupByDay>;
};

/** One month: what it came to, where the money went, then every entry. */
export function MonthCard({
  month,
  separate,
  base,
  picked,
  onToggle,
  onPreview,
}: {
  month: MonthSection;
  /** Money paid back is tracked too, so show it beside the spending. */
  separate: boolean;
  base: string;
  picked: ReadonlySet<number>;
  /** Tapping a category picks it in the filter. */
  onToggle?: (id: number) => void;
  onPreview: (f: { src: string; name: string }) => void;
}) {
  const top = month.categories[0]?.amount ?? 0;
  return (
    <div className="overflow-hidden rounded-2xl border bg-card">
      <div className="flex items-end justify-between gap-3 border-b px-4 py-3">
        <div>
          <h3 className="font-semibold">
            {format(parseISO(`${month.month}-01`), "MMMM yyyy")}
          </h3>
          <p className="text-xs text-muted-foreground">
            {month.count} {month.count === 1 ? "entry" : "entries"}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">Spent</p>
          <p className="tabular text-lg font-bold">
            {formatAmount(month.spent)}
          </p>
          {separate && month.received > 0 && (
            <p className="tabular text-xs font-medium text-income">
              {formatSignedAmount(month.received, "credit")} paid back
            </p>
          )}
        </div>
      </div>

      {month.categories.length > 0 && (
        <ul className="space-y-2 border-b px-4 py-3">
          {month.categories.map((c) => (
            <li key={c.categoryId}>
              <button
                type="button"
                disabled={!onToggle}
                aria-pressed={picked.has(c.categoryId)}
                title={onToggle ? `Show only ${c.name}` : undefined}
                onClick={() => onToggle?.(c.categoryId)}
                className="-mx-1.5 block w-[calc(100%+0.75rem)] rounded-lg px-1.5 py-0.5 text-left enabled:hover:bg-muted"
              >
                <div className="flex items-center gap-2 text-sm">
                  <CategoryIcon icon={c.icon} color={c.color} size="sm" />
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  <span className="tabular shrink-0 text-xs text-muted-foreground">
                    {month.spent > 0
                      ? `${Math.round((c.amount / month.spent) * 100)}%`
                      : ""}
                  </span>
                  <span className="tabular w-24 shrink-0 text-right font-medium">
                    {formatAmount(c.amount)}
                  </span>
                </div>
                <div className="mt-1 ml-8 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${top > 0 ? Math.max((c.amount / top) * 100, 2) : 0}%`,
                      backgroundColor: c.color,
                    }}
                  />
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      {month.days.map((g) => (
        <div key={g.date}>
          <p className="border-b bg-muted/40 px-4 py-2 text-xs font-semibold">
            {dayLabel(g.date)}
          </p>
          <ul className="divide-y border-b last:border-b-0">
            {g.items.map((t) => (
              <li key={t.id} className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <CategoryIcon
                    icon={t.category.icon}
                    color={t.category.color}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {t.type === "credit"
                        ? "Payment received"
                        : t.category.name}
                    </p>
                    {t.note && (
                      <p className="text-xs break-words text-muted-foreground">
                        {t.note}
                      </p>
                    )}
                  </div>
                  <span
                    className={cn(
                      "tabular shrink-0 font-semibold",
                      t.type === "credit" && "text-income",
                    )}
                  >
                    {t.type === "credit"
                      ? formatSignedAmount(t.amount, "credit")
                      : formatAmount(t.amount)}
                  </span>
                </div>
                {t.attachments.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2 pl-13">
                    {t.attachments.map((a) => (
                      <AttachmentPreview
                        key={a.id}
                        file={a}
                        src={`${base}/attachments/${a.id}/file`}
                        onPreview={onPreview}
                      />
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** A bill: photos show as a small thumbnail that opens larger, PDFs as a
 * link. A photo that fails to load falls back to the link too. */
function AttachmentPreview({
  file,
  src,
  onPreview,
}: {
  file: PublicShare["items"][number]["attachments"][number];
  src: string;
  onPreview: (f: { src: string; name: string }) => void;
}) {
  const [broken, setBroken] = useState(false);
  if (file.contentType.startsWith("image/") && !broken)
    return (
      <button
        type="button"
        aria-label={`View ${file.fileName}`}
        onClick={() => onPreview({ src, name: file.fileName })}
        className="size-20 overflow-hidden rounded-lg border bg-muted transition hover:opacity-90 print:size-24"
      >
        <img
          src={src}
          alt={file.fileName}
          loading="lazy"
          onError={() => setBroken(true)}
          className="size-full object-cover"
        />
      </button>
    );
  return (
    <a
      href={src}
      target="_blank"
      rel="noreferrer"
      className="inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs hover:bg-muted print:hidden"
    >
      {file.contentType === "application/pdf" ? (
        <FileText className="size-3.5 shrink-0" />
      ) : (
        <ImageIcon className="size-3.5 shrink-0" />
      )}
      <span className="truncate">{file.fileName}</span>
    </a>
  );
}
