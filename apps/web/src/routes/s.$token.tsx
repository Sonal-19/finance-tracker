import { createFileRoute } from "@tanstack/react-router";
import { CircleCheck, Download, Printer } from "lucide-react";
import { useMemo, useState } from "react";

import { periodLabel } from "@/components/books/share-utils";
import { CategoryIcon } from "@/components/common/category-icon";
import { EmptyState } from "@/components/common/states";
import {
  CategoryFilter,
  groupByDay,
  MonthCard,
  periodCategories,
} from "@/components/link-page/book-share-parts";
import { ReportPayment } from "@/components/link-page/claim-card";
import { PayCard } from "@/components/link-page/pay-card";
import { PublicPage } from "@/components/link-page/public-page";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  type PublicShare,
  usePublicShare,
  useUnlockShare,
} from "@/hooks/use-shares";
import { formatAmount, ymd } from "@/lib/format";

export const Route = createFileRoute("/s/$token")({
  component: SharedBookPage,
});

/** A book someone shared by link. Read-only, no login. */
function SharedBookPage() {
  const { token } = Route.useParams();
  const query = usePublicShare(token);
  const unlock = useUnlockShare(token);
  return (
    <PublicPage query={query} onUnlock={unlock.mutateAsync}>
      {(data) => <SharedBook token={token} data={data} />}
    </PublicPage>
  );
}

function SharedBook({ token, data }: { token: string; data: PublicShare }) {
  const { book, totals, items } = data;
  const due = totals.due;
  const settled = due !== null && totals.spent > 0 && due <= 0;
  const base = `/api/public/shares/${token}`;
  const period = periodLabel(data.fromDate, data.toDate);

  const [preview, setPreview] = useState<{ src: string; name: string } | null>(
    null,
  );
  // Spending categories over the whole period, biggest first.
  const categories = useMemo(() => periodCategories(data.months), [data]);
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const filtering = picked.size > 0;
  const toggle = (id: number) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Newest first, so a month's entries are one run of the list. While some
  // categories are picked, only their spending is shown (payments received
  // belong to no category, so they're left out).
  const monthSections = data.months
    .map((m) => {
      const inMonth = items.filter((t) => ymd(t.date).startsWith(m.month));
      if (!filtering) return { ...m, days: groupByDay(inMonth) };
      const cats = m.categories.filter((c) => picked.has(c.categoryId));
      return {
        ...m,
        categories: cats,
        spent: cats.reduce((n, c) => n + c.amount, 0),
        received: 0,
        count: cats.reduce((n, c) => n + c.count, 0),
        days: groupByDay(
          inMonth.filter(
            (t) => t.type === "debit" && picked.has(t.category.id),
          ),
        ),
      };
    })
    .filter((m) => !filtering || m.count > 0);
  const pickedCategories = categories.filter((c) => picked.has(c.categoryId));
  const csv = `${base}/export.csv${
    filtering ? `?categories=${[...picked].join(",")}` : ""
  }`;

  return (
    <>
      <section className="rounded-3xl border bg-card p-5">
        <div className="flex items-center gap-4">
          <CategoryIcon
            icon={book.icon}
            color={book.color}
            size="lg"
            className="size-14"
          />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold">{book.name}</h1>
            <p className="text-sm text-muted-foreground">
              Shared by {data.ownerName}
              {period && ` · ${period}`}
            </p>
          </div>
        </div>
        {data.message && (
          <p className="mt-3 text-sm whitespace-pre-line">{data.message}</p>
        )}

        {due === null ? (
          <div className="mt-5 text-center">
            <p className="text-sm text-muted-foreground">Total spent</p>
            <p className="tabular text-3xl font-bold">
              {formatAmount(totals.spent)}
            </p>
            <p className="text-xs text-muted-foreground">
              {totals.count} {totals.count === 1 ? "entry" : "entries"}
            </p>
          </div>
        ) : (
          <>
            <div className="mt-5 text-center">
              {settled ? (
                <p className="inline-flex items-center gap-1.5 rounded-full bg-income/10 px-3 py-1 text-sm font-semibold text-income">
                  <CircleCheck className="size-4" /> All paid
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">Yet to be paid</p>
              )}
              <p className="tabular mt-1 text-3xl font-bold">
                {formatAmount(Math.max(due, 0))}
              </p>
              {due < 0 && (
                <p className="text-xs text-muted-foreground">
                  {formatAmount(-due)} paid extra
                </p>
              )}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 text-center text-sm">
              <div className="rounded-xl bg-muted/60 p-2.5">
                <p className="text-xs text-muted-foreground">Spent</p>
                <p className="tabular font-semibold">
                  {formatAmount(totals.spent)}
                </p>
              </div>
              <div className="rounded-xl bg-muted/60 p-2.5">
                <p className="text-xs text-muted-foreground">Paid back</p>
                <p className="tabular font-semibold text-income">
                  {formatAmount(totals.received)}
                </p>
              </div>
            </div>
          </>
        )}
      </section>

      {data.upi && !settled && (
        <PayCard
          upi={data.upi}
          due={due !== null && due > 0 ? due : null}
          note={book.name}
        />
      )}

      {(!settled || data.pendingClaims.length > 0) && (
        <ReportPayment
          token={token}
          ownerName={data.ownerName}
          due={due !== null && due > 0 ? due : null}
          pending={data.pendingClaims}
        />
      )}

      {categories.length > 1 && (
        <CategoryFilter
          categories={categories}
          picked={picked}
          onToggle={toggle}
          onClear={() => setPicked(new Set())}
        />
      )}

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">Month by month</h2>
          <div className="flex gap-1 print:hidden">
            <Button variant="ghost" size="sm" asChild>
              <a href={csv} download>
                <Download /> CSV
              </a>
            </Button>
            <Button variant="ghost" size="sm" onClick={() => window.print()}>
              <Printer /> Print
            </Button>
          </div>
        </div>
        {filtering && (
          <div className="flex items-center gap-3 rounded-2xl bg-muted/60 px-4 py-3 text-sm">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">
                {pickedCategories.map((c) => c.name).join(", ")}
              </p>
              <p className="text-xs text-muted-foreground">
                {pickedCategories.reduce((n, c) => n + c.count, 0)} entries ·{" "}
                {totals.spent > 0
                  ? `${Math.round(
                      (pickedCategories.reduce((n, c) => n + c.amount, 0) /
                        totals.spent) *
                        100,
                    )}% of all spending`
                  : ""}
              </p>
            </div>
            <span className="tabular shrink-0 text-lg font-bold">
              {formatAmount(pickedCategories.reduce((n, c) => n + c.amount, 0))}
            </span>
          </div>
        )}
        {monthSections.length === 0 ? (
          <EmptyState title="Nothing here yet" />
        ) : (
          monthSections.map((m) => (
            <MonthCard
              key={m.month}
              month={m}
              separate={due !== null}
              base={base}
              picked={picked}
              onToggle={categories.length > 1 ? toggle : undefined}
              onPreview={setPreview}
            />
          ))
        )}
        {data.truncated && (
          <p className="text-center text-xs text-muted-foreground">
            Showing the latest {items.length} entries. The totals above count
            all of them.
          </p>
        )}
      </section>

      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-w-3xl p-3 sm:max-w-3xl">
          <DialogTitle className="truncate pr-6 text-sm font-medium">
            {preview?.name}
          </DialogTitle>
          {preview && (
            <img
              src={preview.src}
              alt={preview.name}
              className="max-h-[80dvh] w-full rounded-md object-contain"
            />
          )}
        </DialogContent>
      </Dialog>

      <p className="pb-6 text-center text-xs text-muted-foreground print:hidden">
        A read-only page. Amounts are in Indian rupees.
      </p>
    </>
  );
}
