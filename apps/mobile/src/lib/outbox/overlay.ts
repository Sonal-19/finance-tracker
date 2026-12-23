import { queryClient } from "../cache";
import { realId } from "./store";
import type { Op, TxnBody } from "./types";

/* Pending ops drawn on top of cached answers, so screens show them at once. */

type Named = {
  id: number;
  name: string;
  color?: string | null;
  icon?: string | null;
};

/** A transaction row built from a queued create/edit, shaped like the API's. */
export function pendingTxn<T>(id: number, body: TxnBody, base?: T): T {
  const cats = queryClient.getQueryData<Named[]>(["categories"]) ?? [];
  const accounts =
    queryClient.getQueryData<{
      accounts: (Named & { defaultSince: unknown })[];
    }>(["accounts"])?.accounts ?? [];
  const books =
    queryClient.getQueryData<
      (Named & { defaultSince: unknown; status: string })[]
    >(["books"]) ?? [];
  const cat = cats.find((c) => c.id === body.categoryId);
  // Omitted book = the default one (`bookService.resolve`), so a book-scoped
  // list can tell where a queued row belongs.
  const book =
    books.find((b) => b.id === body.bookId) ??
    (body.bookId ? undefined : books.find((b) => b.defaultSince));
  const acc =
    accounts.find((a) => a.id === body.accountId) ??
    accounts.find((a) => a.defaultSince) ??
    accounts[0];
  const prev = (base ?? {}) as Record<string, unknown>;
  return {
    ...prev,
    id,
    type: body.type,
    amount: body.amount,
    date: body.date,
    note: body.note ?? null,
    category: cat
      ? { id: cat.id, name: cat.name, color: cat.color, icon: cat.icon }
      : (prev.category ?? {
          id: body.categoryId,
          name: "…",
          color: null,
          icon: null,
        }),
    account: acc
      ? { id: acc.id, name: acc.name }
      : (prev.account ?? { id: 0, name: "" }),
    book: book
      ? { id: book.id, name: book.name, color: book.color, icon: book.icon }
      : (prev.book ?? null),
    updatedAt: prev.updatedAt ?? new Date().toISOString(),
    attachmentCount: prev.attachmentCount ?? 0,
    _sync: "pending",
  } as T;
}

/** Applies queued transaction ops to a list from the server. */
export function overlayTxns<T extends { id: number; date: string }>(
  items: T[],
  ops: Op[],
  idMap: Record<string, number>,
  /** Only the newest page gets the new rows. */
  first: boolean,
): T[] {
  let out = items;
  const gone = new Set<number>();
  for (const op of ops) {
    if (op.kind === "txn.delete") gone.add(realId(op.id) ?? op.id);
    if (op.kind === "txn.update") {
      const id = op.id > 0 ? op.id : (idMap[op.id] ?? op.id);
      out = out.map((t) => (t.id === id ? pendingTxn(t.id, op.body, t) : t));
    }
  }
  if (gone.size) out = out.filter((t) => !gone.has(t.id));
  if (first) {
    const fresh = ops
      .filter((o) => o.kind === "txn.create")
      // Sent but the list hasn't been refetched yet: the real row is coming.
      .filter(
        (o) =>
          !out.some((t) => t.id === idMap[(o as { tempId: number }).tempId]),
      )
      .map((o) =>
        pendingTxn<T>(
          (o as { tempId: number }).tempId,
          (o as { body: TxnBody }).body,
        ),
      );
    if (fresh.length)
      out = [...fresh, ...out].sort((a, b) =>
        a.date < b.date ? 1 : a.date > b.date ? -1 : 0,
      );
  }
  return out;
}

/** Queued payments and bills move these balances straight away. */
export function overlayPeople<
  P extends {
    id: number;
    linkedUserId: number | null;
    balance: { net: number };
  },
>(people: P[], ops: Op[]): P[] {
  const delta = new Map<number, number>();
  const linked = new Set(people.flatMap((p) => (p.linkedUserId ? p.id : [])));
  for (const op of ops) {
    if (op.kind !== "settlement.create") continue;
    // "I paid them" to someone on the app counts once they confirm it.
    if (op.body.direction === "paid" && linked.has(op.body.personId)) continue;
    const d =
      op.body.direction === "received" ? -op.body.amount : op.body.amount;
    delta.set(op.body.personId, (delta.get(op.body.personId) ?? 0) + d);
  }
  if (!delta.size) return people;
  return people.map((p) =>
    delta.has(p.id)
      ? {
          ...p,
          balance: {
            ...p.balance,
            net: p.balance.net + (delta.get(p.id) ?? 0),
          },
        }
      : p,
  );
}
