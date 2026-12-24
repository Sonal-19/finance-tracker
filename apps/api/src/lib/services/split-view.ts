import { type SelectSplit } from "$/db/schema";
import { AppError } from "$/lib/errors";
import { amountOf } from "$/lib/utils/money";
import type { ListSplitsQuery } from "$/lib/validations/split-validations";

import { peopleService } from "./people-service";
import { splitBalanceService } from "./split-balance-service";
import {
  awaitingQuery,
  byClientIdQuery,
  categoriesQuery,
  getQuery,
  groupsQuery,
  listQuery,
  openDisputesQuery,
  sharesQuery,
} from "./split-queries";

export const NOT_FOUND = "Split not found";

export const unique = <V>(xs: (V | null | undefined)[]) => [
  ...new Set(xs.filter((x): x is V => x != null)),
];

export async function hydrateSplits(userId: number, rows: SelectSplit[]) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const groupIds = unique(rows.map((r) => r.groupId));
  const catIds = unique(rows.map((r) => r.categoryId));
  const [shares, payers, groups, cats, disputes, awaiting] = await Promise.all([
    sharesQuery.execute({ ids }),
    peopleService.owned(userId, unique(rows.map((r) => r.paidByPersonId))),
    groupIds.length ? groupsQuery.execute({ ids: groupIds }) : [],
    catIds.length ? categoriesQuery.execute({ ids: catIds }) : [],
    openDisputesQuery.execute({ ids }),
    awaitingQuery.execute({ ids }),
  ]);

  return rows.map((r) => {
    const mine = shares.filter((s) => s.splitId === r.id);
    const myShare = mine.find((s) => s.personId === null)?.amount ?? 0;
    const payer = payers.find((x) => x.id === r.paidByPersonId);
    const group = groups.find((g) => g.id === r.groupId);
    const cat = cats.find((c) => c.id === r.categoryId);
    return {
      id: r.id,
      description: r.description,
      date: r.date,
      total: amountOf(r.total),
      method: r.method,
      note: r.note,
      ownShare: r.ownShare,
      accountId: r.accountId,
      eventId: r.eventId,
      bookId: r.bookId,
      clientId: r.clientId,
      updatedAt: r.updatedAt,
      category: cat
        ? { id: cat.id, name: cat.name, icon: cat.icon, color: cat.color }
        : null,
      group: group
        ? {
            id: group.id,
            name: group.name,
            icon: group.icon,
            color: group.color,
          }
        : null,
      paidBy: payer ? { id: payer.id, name: payer.name } : null,
      disputes: disputes
        .filter((d) => d.splitId === r.id)
        .map(({ splitId: _s, ...d }) => d),
      awaiting: awaiting
        .filter((w) => w.splitId === r.id)
        .map(({ userId, name }) => ({ userId, name })),
      myShare: amountOf(myShare),
      myEffect: payer ? -amountOf(myShare) : amountOf(r.total - myShare),
      shares: mine.map((s) => ({
        personId: s.personId,
        name: s.personId === null ? "You" : (s.name ?? "?"),
        amount: amountOf(s.amount),
        value: s.value,
      })),
    };
  });
}

async function hydrateOne(userId: number, row: SelectSplit | undefined) {
  if (!row) return null;
  const [split] = await hydrateSplits(userId, [row]);
  return split ?? null;
}

export function getSplit(userId: number, id: number) {
  return getQuery
    .execute({ id, userId })
    .then((row) => hydrateOne(userId, row));
}

export async function mustGetSplit(userId: number, id: number) {
  const split = await getSplit(userId, id);
  if (!split) throw new AppError(404, NOT_FOUND);
  return split;
}

export async function splitByClientId(userId: number, clientId?: string) {
  if (!clientId) return null;
  return hydrateOne(
    userId,
    await byClientIdQuery.execute({ userId, clientId }),
  );
}

export async function listSplits(
  userId: number,
  { groupId, limit = 50 }: ListSplitsQuery,
) {
  const rows = await listQuery(groupId ? "group" : "all").execute({
    userId,
    groupId,
    limit,
  });
  return hydrateSplits(userId, rows);
}

export async function splitSummary(userId: number) {
  let owedToYou = 0;
  let youOwe = 0;
  for (const b of (await splitBalanceService.combined(userId)).values()) {
    if (b.net > 0) owedToYou += b.net;
    else youOwe -= b.net;
  }
  return {
    owedToYou: amountOf(owedToYou),
    youOwe: amountOf(youOwe),
    net: amountOf(owedToYou - youOwe),
  };
}
