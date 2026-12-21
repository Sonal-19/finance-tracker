import { db } from "$/db";
import {
  attachmentsTable,
  recurringRulesTable as R,
  recurringSharesTable as S,
  transactionsTable as T,
} from "$/db/schema";
import {
  acceptedShares,
  postSharedOccurrence,
} from "$/lib/services/recurring-service";
import { and, eq, gte, isNull } from "drizzle-orm";

// Usage: bun run --cwd apps/api db:split-shared-recurring [--apply]
// Before shared expense rules posted as splits, each occurrence was booked
// whole as the owner's expense and nobody owed their share. This turns those
// occurrences (posted after the share was accepted) into splits. Dry run
// unless --apply. Sends no notices or chat cards: balances read the splits.
const apply = process.argv.includes("--apply");

const rules = await db
  .selectDistinct({ rule: R })
  .from(R)
  .innerJoin(S, eq(S.ruleId, R.id))
  .where(and(eq(S.status, "accepted"), eq(R.type, "debit")));

const made = new Map<number, number[]>();
for (const { rule } of rules) {
  const shares = await acceptedShares(db, rule.id);
  const owed = shares.reduce((a, s) => a + s.amount, 0);
  if (!shares.length || owed > rule.amount) continue;
  // Only occurrences on or after the last acceptance owe every share.
  const [since] = await db
    .select({ at: S.decidedAt })
    .from(S)
    .where(and(eq(S.ruleId, rule.id), eq(S.status, "accepted")))
    .orderBy(S.decidedAt);
  const from = (since?.at ?? new Date()).toISOString().slice(0, 10);
  const txns = await db
    .select()
    .from(T)
    .where(
      and(
        eq(T.recurringId, rule.id),
        eq(T.userId, rule.userId),
        isNull(T.splitId),
        gte(T.date, from),
      ),
    );
  for (const t of txns) {
    console.info(
      `rule ${rule.id} "${rule.note}" txn ${t.id} ${t.date} ${t.amount} → split, owed ${owed}`,
    );
    if (!apply) continue;
    const id = await db.transaction(async (tx) => {
      const sid = await postSharedOccurrence(tx, rule, t.date, shares);
      const [own] = await tx
        .select({ id: T.id })
        .from(T)
        .where(eq(T.splitId, sid));
      if (own)
        await tx
          .update(attachmentsTable)
          .set({ transactionId: own.id })
          .where(eq(attachmentsTable.transactionId, t.id));
      await tx.delete(T).where(eq(T.id, t.id));
      return sid;
    });
    made.set(rule.userId, [...(made.get(rule.userId) ?? []), id]);
  }
}
console.info(
  apply
    ? `✅ ${[...made.values()].flat().length} split(s) made`
    : "Dry run: pass --apply",
);
process.exit(0);
