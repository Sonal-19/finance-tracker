import { db } from "$/db";
import { p, variants } from "$/db/prepared";
import {
  peopleTable as P,
  settlementsTable as ST,
  sharedSplitPrefsTable as PREFS,
  splitSharesTable as SS,
  splitsTable as S,
} from "$/db/schema";
import { amountOf } from "$/lib/utils/money";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";

export type Balance = {
  owedToMe: number;
  iOwe: number;
  received: number;
  paid: number;
  net: number;
};

const empty = (): Balance => ({
  owedToMe: 0,
  iOwe: 0,
  received: 0,
  paid: 0,
  net: 0,
});

function tally() {
  const map = new Map<number, Balance>();
  const get = (id: number) => {
    let b = map.get(id);
    if (!b) {
      b = empty();
      map.set(id, b);
    }
    return b;
  };
  return { map, get };
}

export const agreedBy = (
  person: typeof SS.personId | typeof S.paidByPersonId,
) =>
  sql`not exists (select 1 from ${PREFS} pr join ${P} ap on ap.linked_user_id = pr.user_id where pr.split_id = ${S.id} and ap.id = ${person} and pr.decision = 'awaiting')`;

export const settledUp = eq(ST.status, "confirmed");

const sum = sql<string>`sum(${SS.amount})`;

const theyPaidQuery = db
  .select({ other: S.userId, total: sum })
  .from(SS)
  .innerJoin(S, eq(S.id, SS.splitId))
  .innerJoin(P, eq(P.id, SS.personId))
  .where(
    and(
      eq(P.linkedUserId, p("userId")),
      isNull(S.paidByPersonId),
      agreedBy(SS.personId),
    ),
  )
  .groupBy(S.userId)
  .prepare("balance_they_paid");

const iPaidForThemQuery = db
  .select({ other: S.userId, total: sum })
  .from(SS)
  .innerJoin(S, eq(S.id, SS.splitId))
  .innerJoin(P, eq(P.id, S.paidByPersonId))
  .where(
    and(
      eq(P.linkedUserId, p("userId")),
      isNull(SS.personId),
      agreedBy(S.paidByPersonId),
    ),
  )
  .groupBy(S.userId)
  .prepare("balance_i_paid_for_them");

const theirSettlementsQuery = db
  .select({
    other: ST.userId,
    direction: ST.direction,
    total: sql<string>`sum(${ST.amount})`,
  })
  .from(ST)
  .innerJoin(P, eq(P.id, ST.personId))
  .where(and(eq(P.linkedUserId, p("userId")), settledUp))
  .groupBy(ST.userId, ST.direction)
  .prepare("balance_their_settlements");

export const linkedPeopleQuery = db
  .select({ id: P.id, linked: P.linkedUserId })
  .from(P)
  .where(and(eq(P.userId, p("userId")), isNotNull(P.linkedUserId)))
  .prepare("balance_linked_people");

type GroupShape = "all" | "group";
const inGroup = (
  shape: GroupShape,
  col: typeof S.groupId | typeof ST.groupId,
) => (shape === "group" ? eq(col, p("groupId")) : undefined);

const owedToUserQuery = variants((shape: GroupShape) =>
  db
    .select({ personId: SS.personId, total: sum })
    .from(SS)
    .innerJoin(S, eq(S.id, SS.splitId))
    .where(
      and(
        eq(S.userId, p("userId")),
        isNull(S.paidByPersonId),
        isNotNull(SS.personId),
        agreedBy(SS.personId),
        inGroup(shape, S.groupId),
      ),
    )
    .groupBy(SS.personId)
    .prepare(`balance_owed_to_user_${shape}`),
);

const owedByUserQuery = variants((shape: GroupShape) =>
  db
    .select({ personId: S.paidByPersonId, total: sum })
    .from(SS)
    .innerJoin(S, eq(S.id, SS.splitId))
    .where(
      and(
        eq(S.userId, p("userId")),
        isNotNull(S.paidByPersonId),
        isNull(SS.personId),
        agreedBy(S.paidByPersonId),
        inGroup(shape, S.groupId),
      ),
    )
    .groupBy(S.paidByPersonId)
    .prepare(`balance_owed_by_user_${shape}`),
);

const settledQuery = variants((shape: GroupShape) =>
  db
    .select({
      personId: ST.personId,
      direction: ST.direction,
      total: sql<string>`sum(${ST.amount})`,
    })
    .from(ST)
    .where(
      and(eq(ST.userId, p("userId")), settledUp, inGroup(shape, ST.groupId)),
    )
    .groupBy(ST.personId, ST.direction)
    .prepare(`balance_settled_${shape}`),
);

class SplitBalanceService {
  async ofPeople(userId: number, groupId?: number) {
    const shape = groupId ? "group" : "all";
    const args = { userId, groupId };
    const [owed, owe, settled] = await Promise.all([
      owedToUserQuery(shape).execute(args),
      owedByUserQuery(shape).execute(args),
      settledQuery(shape).execute(args),
    ]);
    const { map, get } = tally();
    for (const r of owed)
      if (r.personId) get(r.personId).owedToMe += Number(r.total);
    for (const r of owe)
      if (r.personId) get(r.personId).iOwe += Number(r.total);
    for (const r of settled) {
      const b = get(r.personId);
      if (r.direction === "received") b.received += Number(r.total);
      else b.paid += Number(r.total);
    }
    for (const b of map.values())
      b.net = b.owedToMe - b.iOwe - b.received + b.paid;
    return map;
  }

  private async counterpart(userId: number) {
    const [owed, owe, settled] = await Promise.all([
      theyPaidQuery.execute({ userId }),
      iPaidForThemQuery.execute({ userId }),
      theirSettlementsQuery.execute({ userId }),
    ]);
    const { map, get } = tally();
    for (const r of owed) get(r.other).owedToMe += Number(r.total);
    for (const r of owe) get(r.other).iOwe += Number(r.total);
    for (const r of settled) {
      const b = get(r.other);
      if (r.direction === "received") b.received += Number(r.total);
      else b.paid += Number(r.total);
    }
    return map;
  }

  async combined(userId: number) {
    const [own, theirs, linked] = await Promise.all([
      this.ofPeople(userId),
      this.counterpart(userId),
      linkedPeopleQuery.execute({ userId }),
    ]);
    for (const person of linked) {
      const t = theirs.get(person.linked!);
      if (!t) continue;
      let b = own.get(person.id);
      if (!b) {
        b = empty();
        own.set(person.id, b);
      }
      b.owedToMe += t.iOwe;
      b.iOwe += t.owedToMe;
      b.received += t.paid;
      b.paid += t.received;
      b.net = b.owedToMe - b.iOwe - b.received + b.paid;
    }
    return own;
  }

  toRupees(b: Balance | undefined) {
    const x = b ?? empty();
    return {
      owedToMe: amountOf(x.owedToMe),
      iOwe: amountOf(x.iOwe),
      received: amountOf(x.received),
      paid: amountOf(x.paid),
      net: amountOf(x.net),
    };
  }
}

export const splitBalanceService = new SplitBalanceService();
