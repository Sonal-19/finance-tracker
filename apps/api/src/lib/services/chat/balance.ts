import type { SelectChatRoom, splitGroupsTable } from "$/db/schema";
import { splitBalanceService } from "$/lib/services/split-balance-service";
import { splitPaidService } from "$/lib/services/split-paid-service";
import { amountOf } from "$/lib/utils/money";

import {
  cardAwaitingQuery,
  cardDisputesQuery,
  cardSharesQuery,
  cardSplitsQuery,
  groupMemberPeopleQuery,
  pairPersonsQuery,
  userCardQuery,
} from "./queries";

export async function splitCards(viewerId: number, ids: number[]) {
  const out = new Map<number, ReturnType<typeof card>>();
  if (!ids.length) return out;
  const [splits, shares, disputes, awaiting, left] = await Promise.all([
    cardSplitsQuery.execute({ ids }),
    cardSharesQuery.execute({ ids }),
    cardDisputesQuery.execute({ ids }),
    cardAwaitingQuery.execute({ ids }),
    splitPaidService.left(viewerId),
  ]);

  function card(s: (typeof splits)[number]) {
    const sp = s.split;
    const mine = shares.filter((x) => x.splitId === sp.id);
    const ownerShare = mine.find((x) => x.personId === null)?.amount ?? 0;
    const isOwner = sp.userId === viewerId;
    const viewerShare = isOwner
      ? ownerShare
      : (mine.find((x) => x.linked === viewerId)?.amount ?? null);
    const payerIsViewer = isOwner
      ? sp.paidByPersonId === null
      : s.payerLinked === viewerId;
    let effect = 0;
    if (isOwner)
      effect = sp.paidByPersonId === null ? sp.total - ownerShare : -ownerShare;
    else if (sp.paidByPersonId === null && viewerShare !== null)
      effect = -viewerShare;
    else if (payerIsViewer) effect = ownerShare;
    const waiting = awaiting.filter((w) => w.splitId === sp.id);
    const ds = disputes.filter((d) => d.splitId === sp.id);
    return {
      id: sp.id,
      description: sp.description,
      total: amountOf(sp.total),
      date: sp.date,
      note: sp.note,
      method: sp.method,
      updatedAt: sp.updatedAt,
      category: s.category?.name ? s.category : null,
      owner: { id: sp.userId, name: s.ownerName },
      paidBy: {
        name:
          sp.paidByPersonId === null ? s.ownerName : (s.payerName ?? "Someone"),
        isMe: payerIsViewer,
      },
      shares: mine.map((x) => ({
        name:
          x.personId === null ? s.ownerName : (x.linkedName ?? x.name ?? "?"),
        amount: amountOf(x.amount),
        percent: sp.method === "percent" ? x.value : null,
        isMe: x.personId === null ? isOwner : x.linked === viewerId,
      })),
      role: isOwner
        ? ("owner" as const)
        : viewerShare !== null || payerIsViewer
          ? ("participant" as const)
          : ("viewer" as const),
      myShare: viewerShare === null ? null : amountOf(viewerShare),
      myEffect: amountOf(effect),
      left: left.get(sp.id) ?? null,
      awaiting: waiting.map(({ userId, name }) => ({ userId, name })),
      needsMyAgreement: waiting.some((w) => w.userId === viewerId),
      disputes: ds.map(({ splitId: _s, ...d }) => ({
        ...d,
        isMe: d.userId === viewerId,
      })),
      myDispute: ds.find((d) => d.userId === viewerId)?.status ?? null,
    };
  }
  for (const s of splits) out.set(s.split.id, card(s));
  return out;
}

async function pairBalance(viewerId: number, otherId: number) {
  const persons = await pairPersonsQuery.execute({ a: viewerId, b: otherId });
  const myPerson = persons.find((p) => p.userId === viewerId) ?? null;
  const theirPerson = persons.find((p) => p.userId === otherId) ?? null;
  const [mine, theirs] = await Promise.all([
    myPerson
      ? splitBalanceService
          .ofPeople(viewerId)
          .then((m) => m.get(myPerson.id)?.net ?? 0)
      : 0,
    theirPerson
      ? splitBalanceService
          .ofPeople(otherId)
          .then((m) => m.get(theirPerson.id)?.net ?? 0)
      : 0,
  ]);
  return { mine, theirs, myPersonId: myPerson?.id ?? null };
}

const userCard = async (id: number) =>
  (await userCardQuery.execute({ id }))[0]!;

export async function roomBalance(
  viewerId: number,
  room: SelectChatRoom,
  group: typeof splitGroupsTable.$inferSelect | null,
) {
  type Member = {
    personId: number;
    userId: number | null;
    name: string;
    net: number;
  };
  const otherId =
    room.kind === "direct"
      ? room.userLo === viewerId
        ? room.userHi!
        : room.userLo!
      : group!.userId;

  if (room.kind === "direct" || otherId !== viewerId) {
    const [pair, other, me] = await Promise.all([
      pairBalance(viewerId, otherId),
      userCard(otherId),
      userCard(viewerId),
    ]);
    return {
      kind: room.kind,
      net: amountOf(pair.mine - pair.theirs),
      fromMyBooks: amountOf(pair.mine),
      fromTheirBooks: amountOf(-pair.theirs),
      myPersonId: pair.myPersonId,
      myUpiId: me.upiId,
      other,
      members: [] as Member[],
    };
  }

  const g = group!;
  const [owner, people, balances] = await Promise.all([
    userCard(g.userId),
    groupMemberPeopleQuery.execute({ groupId: g.id }),
    splitBalanceService.combined(g.userId),
  ]);
  const members: Member[] = people.map((p) => ({
    personId: p.id,
    userId: p.linked,
    name: p.linkedName ?? p.name,
    net: amountOf(balances.get(p.id)?.net ?? 0),
  }));
  return {
    kind: "group" as const,
    net: members.reduce((a, m) => a + m.net, 0),
    fromMyBooks: 0,
    fromTheirBooks: 0,
    myPersonId: null as number | null,
    myUpiId: owner.upiId,
    other: owner,
    members,
  };
}
