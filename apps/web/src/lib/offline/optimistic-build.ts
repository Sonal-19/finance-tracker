import type { QueryClient } from "@tanstack/react-query";

import type { AppEvent, Transfer, TransferInput } from "@/hooks/use-accounts";
import type { Book } from "@/hooks/use-books";
import type { Category } from "@/hooks/use-categories";
import type { Person, Split, SplitGroup, SplitInput } from "@/hooks/use-splits";
import type { Txn, TxnInput } from "@/hooks/use-transactions";
import { qk } from "@/lib/query-keys";
import { previewShares } from "@/lib/split";

import type { AccountsData } from "./optimistic-patch";
import type { SyncMark } from "./outbox";

const nowIso = () => new Date().toISOString();

/* ------------------------------ builders ------------------------------ */

/** A transaction row as the server would return it, from cached lookups. */
export function buildTxn(
  qc: QueryClient,
  id: number,
  body: TxnInput,
  base?: Txn | null,
  clientId?: string,
): Txn & SyncMark {
  const categories = qc.getQueryData<Category[]>(qk.categories.all) ?? [];
  const accounts =
    qc.getQueryData<AccountsData>(qk.accounts.all)?.accounts ?? [];
  const books = qc.getQueryData<Book[]>(qk.books.all) ?? [];
  const events = qc.getQueryData<AppEvent[]>(qk.events.all) ?? [];

  const cat = categories.find((c) => c.id === body.categoryId);
  const activeAccounts = accounts.filter((a) => a.status === "active");
  const account =
    accounts.find((a) => a.id === body.accountId) ??
    (body.accountId === undefined
      ? (activeAccounts.find((a) => a.defaultSince) ?? activeAccounts[0])
      : undefined);
  const activeBooks = books.filter((b) => b.status === "active");
  const book =
    books.find((b) => b.id === body.bookId) ??
    (body.bookId === undefined
      ? (activeBooks.find((b) => b.defaultSince) ?? activeBooks[0])
      : undefined);
  const event = body.eventId
    ? events.find((e) => e.id === body.eventId)
    : undefined;

  const foreign = body.currency && body.currency !== "INR";
  const rate = foreign
    ? (body.fxRate ?? cachedFxRate(qc, body.date) ?? base?.fxRate ?? 0)
    : null;

  return {
    id,
    type: body.type,
    amount: foreign ? Math.round(body.amount * (rate ?? 0)) : body.amount,
    date: body.date,
    note: body.note?.trim() || null,
    originalAmount: foreign ? body.amount : null,
    originalCurrency: foreign ? (body.currency ?? null) : null,
    fxRate: rate,
    recurringId: base?.recurringId ?? null,
    splitId: base?.splitId ?? null,
    sharedSplitId: base?.sharedSplitId ?? null,
    createdAt: base?.createdAt ?? nowIso(),
    // The server's version this edit started from, never this device's clock:
    // it's the base the next edit's conflict check is sent with.
    updatedAt: base?.updatedAt ?? nowIso(),
    clientId: base?.clientId ?? clientId ?? null,
    attachmentCount: base?.attachmentCount ?? 0,
    category: cat
      ? { id: cat.id, name: cat.name, icon: cat.icon, color: cat.color }
      : (base?.category ?? {
          id: body.categoryId,
          name: "…",
          icon: "circle",
          color: "#94a3b8",
        }),
    account: account
      ? {
          id: account.id,
          name: account.name,
          icon: account.icon,
          color: account.color,
        }
      : (base?.account ?? {
          id: body.accountId ?? 0,
          name: "…",
          icon: "wallet",
          color: "#94a3b8",
        }),
    book: book
      ? {
          id: book.id,
          name: book.name,
          icon: book.icon,
          color: book.color,
          totals: book.totals,
        }
      : (base?.book ?? {
          id: body.bookId ?? 0,
          name: "…",
          icon: "book",
          color: "#94a3b8",
          totals: "included",
        }),
    event: event
      ? { id: event.id, name: event.name, icon: event.icon, color: event.color }
      : null,
    _sync: "pending",
  } as unknown as Txn & SyncMark;
}

/** Best known USD→INR rate for a date while offline. */
function cachedFxRate(qc: QueryClient, date: string): number | null {
  const exact = qc.getQueryData<{ rate: number }>(qk.fx.rate("USD", date));
  if (exact) return exact.rate;
  const any = qc
    .getQueriesData<{ rate: number }>({ queryKey: qk.fx.currency("USD") })
    .find(([, d]) => d?.rate)?.[1];
  return any?.rate ?? null;
}

export function buildTransfer(
  qc: QueryClient,
  id: number,
  body: TransferInput,
): Transfer & SyncMark {
  const accounts =
    qc.getQueryData<AccountsData>(qk.accounts.all)?.accounts ?? [];
  const pick = (aid: number) => {
    const a = accounts.find((x) => x.id === aid);
    return a
      ? { id: a.id, name: a.name, icon: a.icon, color: a.color }
      : { id: aid, name: "…", icon: "wallet", color: "#94a3b8" };
  };
  return {
    id,
    amount: body.amount,
    date:
      body.date ??
      new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }),
    note: body.note?.trim() || null,
    from: pick(body.fromAccountId),
    to: pick(body.toAccountId),
    _sync: "pending",
  } as Transfer & SyncMark;
}

export function buildSplit(
  qc: QueryClient,
  id: number,
  body: SplitInput,
  base?: Split | null,
): Split & SyncMark {
  const categories = qc.getQueryData<Category[]>(qk.categories.all) ?? [];
  const groups = qc.getQueryData<SplitGroup[]>(qk.splitGroups.all) ?? [];
  const people = qc.getQueryData<Person[]>(qk.people.all) ?? [];
  const cat = categories.find((c) => c.id === body.categoryId);
  const group = groups.find((g) => g.id === body.groupId);
  const payer = people.find((p) => p.id === body.paidByPersonId);
  const keyOf = (pid: number | null) => (pid === null ? "me" : String(pid));
  const { amounts } = previewShares(
    body.total,
    body.method,
    body.participants.map((p) => ({
      key: keyOf(p.personId),
      value: p.value ?? 0,
    })),
  );
  const myShare = amounts.me ?? 0;
  return {
    id,
    description: body.description.trim(),
    date: body.date,
    total: body.total,
    method: body.method,
    note: body.note?.trim() || null,
    ownShare: body.ownShare,
    accountId: body.accountId ?? null,
    eventId: body.eventId ?? null,
    bookId: body.bookId ?? null,
    clientId: base?.clientId ?? null,
    updatedAt: base?.updatedAt ?? nowIso(),
    category: cat
      ? { id: cat.id, name: cat.name, icon: cat.icon, color: cat.color }
      : null,
    group: group
      ? { id: group.id, name: group.name, icon: group.icon, color: group.color }
      : null,
    paidBy: payer ? { id: payer.id, name: payer.name } : null,
    myShare,
    myEffect: payer ? -myShare : body.total - myShare,
    shares: body.participants.map((p) => ({
      personId: p.personId,
      name:
        p.personId === null
          ? "You"
          : (people.find((x) => x.id === p.personId)?.name ?? "?"),
      amount: amounts[keyOf(p.personId)] ?? 0,
      value: p.value ?? null,
    })),
    _sync: "pending",
  } as unknown as Split & SyncMark;
}
