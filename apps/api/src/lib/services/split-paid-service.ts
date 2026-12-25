import { db } from "$/db";
import { p } from "$/db/prepared";
import {
  peopleTable as P,
  settlementsTable as ST,
  splitSharesTable as SS,
  splitsTable as S,
} from "$/db/schema";
import { type LedgerEntry, settleInOrder } from "$/lib/utils/settle-order";
import { and, eq, isNotNull, isNull } from "drizzle-orm";

import {
  agreedBy,
  linkedPeopleQuery,
  settledUp,
} from "./split-balance-service";

const bill = {
  bill: S.id,
  amount: SS.amount,
  date: S.date,
  createdAt: S.createdAt,
};
const payment = {
  direction: ST.direction,
  amount: ST.amount,
  date: ST.date,
  createdAt: ST.createdAt,
};

const owedToUserQuery = db
  .select({ who: SS.personId, ...bill })
  .from(SS)
  .innerJoin(S, eq(S.id, SS.splitId))
  .where(
    and(
      eq(S.userId, p("userId")),
      isNull(S.paidByPersonId),
      isNotNull(SS.personId),
      agreedBy(SS.personId),
    ),
  )
  .prepare("paid_owed_to_user");

const owedByUserQuery = db
  .select({ who: S.paidByPersonId, ...bill })
  .from(SS)
  .innerJoin(S, eq(S.id, SS.splitId))
  .where(
    and(
      eq(S.userId, p("userId")),
      isNotNull(S.paidByPersonId),
      isNull(SS.personId),
      agreedBy(S.paidByPersonId),
    ),
  )
  .prepare("paid_owed_by_user");

const paymentsQuery = db
  .select({ who: ST.personId, ...payment })
  .from(ST)
  .where(and(eq(ST.userId, p("userId")), settledUp))
  .prepare("paid_payments");

const theyPaidQuery = db
  .select({ who: S.userId, ...bill })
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
  .prepare("paid_they_paid");

const iPaidForThemQuery = db
  .select({ who: S.userId, ...bill })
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
  .prepare("paid_i_paid_for_them");

const theirPaymentsQuery = db
  .select({ who: ST.userId, ...payment })
  .from(ST)
  .innerJoin(P, eq(P.id, ST.personId))
  .where(and(eq(P.linkedUserId, p("userId")), settledUp))
  .prepare("paid_their_payments");

type Row = {
  who: number | null;
  amount: number;
  date: string;
  createdAt: Date;
};

class SplitPaidService {
  // Every bill between the user and each person, with what payments left of it.
  // The same rows as `splitBalanceService.combined`, so the two always agree.
  async bills(userId: number) {
    const args = { userId };
    const [owed, owe, paid, theyPaid, iPaid, theirPaid, linked] =
      await Promise.all([
        owedToUserQuery.execute(args),
        owedByUserQuery.execute(args),
        paymentsQuery.execute(args),
        theyPaidQuery.execute(args),
        iPaidForThemQuery.execute(args),
        theirPaymentsQuery.execute(args),
        linkedPeopleQuery.execute(args),
      ]);
    const personOf = new Map(linked.map((x) => [x.linked, x.id]));
    const ledgers = new Map<string, LedgerEntry[]>();
    const add = (key: string, r: Row, id: number | null, sign: 1 | -1) => {
      const list = ledgers.get(key) ?? [];
      ledgers.set(key, list);
      list.push({
        bill: id,
        amount: sign * r.amount,
        date: r.date,
        at: r.createdAt.getTime(),
      });
    };
    const mine = (r: Row) => `p${r.who}`;
    const theirs = (r: Row) => {
      const person = personOf.get(r.who);
      return person ? `p${person}` : `u${r.who}`;
    };
    for (const r of owed) add(mine(r), r, r.bill, 1);
    for (const r of owe) add(mine(r), r, r.bill, -1);
    for (const r of paid)
      add(mine(r), r, null, r.direction === "received" ? -1 : 1);
    for (const r of theyPaid) add(theirs(r), r, r.bill, -1);
    for (const r of iPaid) add(theirs(r), r, r.bill, 1);
    for (const r of theirPaid)
      add(theirs(r), r, null, r.direction === "received" ? 1 : -1);

    return [...ledgers].flatMap(([key, entries]) => {
      const left = settleInOrder(entries);
      return entries.flatMap((e) =>
        e.bill === null || !e.amount
          ? []
          : [
              {
                key,
                splitId: e.bill,
                amount: Math.abs(e.amount),
                left: left.get(e.bill) ?? 0,
              },
            ],
      );
    });
  }

  // Unpaid paise per bill, only for bills a payment has touched.
  async left(userId: number, personId?: number) {
    const sums = new Map<number, { amount: number; left: number }>();
    for (const b of await this.bills(userId)) {
      if (personId && b.key !== `p${personId}`) continue;
      const s = sums.get(b.splitId) ?? { amount: 0, left: 0 };
      sums.set(b.splitId, {
        amount: s.amount + b.amount,
        left: s.left + b.left,
      });
    }
    return new Map(
      [...sums].flatMap(([id, s]) =>
        s.left < s.amount ? [[id, s.left] as const] : [],
      ),
    );
  }
}

export const splitPaidService = new SplitPaidService();
