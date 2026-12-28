import { useState } from "react";

import { SectionCard } from "@/components/app/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  type AgentOverview,
  type AgentTxn,
  type AgentTxnFilters,
  useAgentDeleteTxn,
  useAgentTxns,
} from "@/hooks/use-agent-session";
import { formatAmount } from "@/lib/format";
import { onError, savedToast } from "@/lib/mutation-feedback";

import { EditTransaction } from "./agent-edit";

const PAGE = 20;
const SORTS = ["newest", "oldest", "largest", "smallest"] as const;
const selectClass =
  "h-11 w-full rounded-md border border-input bg-transparent px-3 md:h-9";

type Draft = {
  q: string;
  from: string;
  to: string;
  categoryId: string;
  accountId: string;
  sort: string;
};
const EMPTY: Draft = {
  q: "",
  from: "",
  to: "",
  categoryId: "",
  accountId: "",
  sort: "newest",
};

export function TransactionBrowser({
  data,
  mayEdit,
  mayDelete,
}: {
  data: AgentOverview;
  mayEdit: boolean;
  mayDelete: boolean;
}) {
  const [draft, setDraft] = useState(EMPTY);
  const [applied, setApplied] = useState(EMPTY);
  const [offset, setOffset] = useState(0);
  const [editing, setEditing] = useState<AgentTxn | null>(null);
  const filters: AgentTxnFilters = {
    limit: PAGE,
    offset,
    sort: applied.sort as (typeof SORTS)[number],
    ...(applied.q && { q: applied.q }),
    ...(applied.from && { from: applied.from }),
    ...(applied.to && { to: applied.to }),
    ...(applied.categoryId && { categoryIds: applied.categoryId }),
    ...(applied.accountId && { accountId: Number(applied.accountId) }),
  };
  const { data: page, error, isFetching } = useAgentTxns(filters);
  const { remove, asking } = useAgentDeleteTxn();
  const set = (k: keyof Draft) => (e: { target: { value: string } }) =>
    setDraft((d) => ({ ...d, [k]: e.target.value }));
  const columns = [
    "Id",
    "Date",
    "Category",
    "Payment method",
    "Book",
    "Note",
    "Added by",
  ];
  return (
    <SectionCard title="Transactions">
      <form
        className="mb-4 grid gap-3 sm:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          setOffset(0);
          setApplied(draft);
        }}
      >
        <Input
          aria-label="Search note or category"
          placeholder="Search note or category"
          value={draft.q}
          onChange={set("q")}
        />
        <Input
          aria-label="From date"
          type="text"
          placeholder="From yyyy-MM-dd"
          value={draft.from}
          onChange={set("from")}
        />
        <Input
          aria-label="To date"
          type="text"
          placeholder="To yyyy-MM-dd"
          value={draft.to}
          onChange={set("to")}
        />
        <select
          aria-label="Category"
          className={selectClass}
          value={draft.categoryId}
          onChange={set("categoryId")}
        >
          <option value="">Any category</option>
          {data.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Payment method"
          className={selectClass}
          value={draft.accountId}
          onChange={set("accountId")}
        >
          <option value="">Any payment method</option>
          {data.accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort"
          className={selectClass}
          value={draft.sort}
          onChange={set("sort")}
        >
          {SORTS.map((s) => (
            <option key={s} value={s}>
              {s[0]!.toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>
        <div className="flex gap-2 sm:col-span-3">
          <Button type="submit" variant="outline" size="sm">
            Search
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setDraft(EMPTY);
              setApplied(EMPTY);
              setOffset(0);
            }}
          >
            Clear
          </Button>
        </div>
      </form>
      {asking !== null && (
        <p role="status" className="mb-3 rounded-xl bg-accent p-3 text-sm">
          The user was asked to allow the delete of transaction {asking}. Keep
          this page open: it is deleted as soon as they say yes.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
      {page && (
        <>
          <p className="mb-2 text-sm text-muted-foreground">
            {page.totals.count} match: income {formatAmount(page.totals.income)}
            , expenses {formatAmount(page.totals.expense)}. {page.scope}
          </p>
          <div className="relative overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  {columns.map((h) => (
                    <th key={h} className="py-1 pr-3 font-medium">
                      {h}
                    </th>
                  ))}
                  <th className="py-1 text-right font-medium">Amount</th>
                  {(mayEdit || mayDelete) && (
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y">
                {page.items.map((t) => {
                  const shared = t.splitId !== null || t.sharedSplitId !== null;
                  return (
                    <tr key={t.id}>
                      <td className="py-2 pr-3">{t.id}</td>
                      <td className="py-2 pr-3 whitespace-nowrap">{t.date}</td>
                      <td className="py-2 pr-3">{t.category.name}</td>
                      <td className="py-2 pr-3">{t.account.name}</td>
                      <td className="py-2 pr-3">{t.book.name}</td>
                      <td className="py-2 pr-3">
                        {t.note}
                        {shared && (
                          <span className="ml-1 text-muted-foreground">
                            (split {t.splitId ?? t.sharedSplitId})
                          </span>
                        )}
                      </td>
                      <td className="py-2 pr-3">{t.agent?.name ?? "User"}</td>
                      <td className="tabular py-2 text-right whitespace-nowrap">
                        {t.type === "credit" ? "+" : "−"}
                        {formatAmount(t.amount)}
                        {t.originalCurrency && (
                          <span className="block text-xs text-muted-foreground">
                            {t.originalCurrency} {(t.originalAmount ?? 0) / 100}
                          </span>
                        )}
                      </td>
                      {(mayEdit || mayDelete) && (
                        <td className="space-x-2 py-2 pl-3 text-right whitespace-nowrap">
                          {mayEdit && !shared && (
                            <Button
                              size="sm"
                              variant="outline"
                              aria-label={`Edit transaction ${t.id}`}
                              onClick={() => setEditing(t)}
                            >
                              Edit
                            </Button>
                          )}
                          {mayDelete && (
                            <Button
                              size="sm"
                              variant="outline"
                              aria-label={`Delete transaction ${t.id}`}
                              disabled={remove.isPending}
                              onClick={() =>
                                remove.mutate(t.id, {
                                  onSuccess: () =>
                                    savedToast("Transaction deleted"),
                                  onError,
                                })
                              }
                            >
                              Delete
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex items-center gap-2 text-sm">
            <Button
              size="sm"
              variant="outline"
              disabled={offset === 0 || isFetching}
              onClick={() => setOffset(Math.max(0, offset - PAGE))}
            >
              Previous
            </Button>
            <span className="text-muted-foreground">
              {page.items.length
                ? `${offset + 1}–${offset + page.items.length}`
                : "No transactions"}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={!page.hasMore || isFetching}
              onClick={() => setOffset(offset + PAGE)}
            >
              Next
            </Button>
          </div>
        </>
      )}
      {editing && (
        <EditTransaction
          txn={editing}
          data={data}
          onClose={() => setEditing(null)}
        />
      )}
    </SectionCard>
  );
}
