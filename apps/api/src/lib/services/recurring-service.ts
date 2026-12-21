import { db, type Executor, type TX } from "$/db";
import { p, variants } from "$/db/prepared";
import {
  categoriesTable,
  type Frequency,
  peopleTable,
  recurringRulesTable,
  recurringSharesTable,
  type SelectRecurringRule,
  sharedSplitPrefsTable,
  splitSharesTable,
  splitsTable,
  transactionsTable,
  usersTable,
} from "$/db/schema";
import { addDays, addMonths, today } from "$/lib/utils/period";
import { and, eq, isNotNull, lte } from "drizzle-orm";

import { postSplitCard } from "./chat-service";
import { notifySplitChange, splitSnapshot } from "./split-notify-service";
import { splitService } from "./split-service";

/** Next occurrence after `date`. Monthly/yearly keep the start date's day-of-month. */
export function nextOccurrence(
  freq: Frequency,
  date: string,
  startDate: string,
) {
  const anchorDay = Number(startDate.slice(8, 10));
  switch (freq) {
    case "daily":
      return addDays(date, 1);
    case "weekly":
      return addDays(date, 7);
    case "monthly":
      return addMonths(date, 1, anchorDay);
    case "yearly":
      return addMonths(date, 12, anchorDay);
  }
}

export type AcceptedShare = {
  personId: number;
  userId: number;
  amount: number;
};

/** The people who accepted a share of this rule: each owes the owner their part. */
export const acceptedShares = (
  tx: Executor,
  ruleId: number,
): Promise<AcceptedShare[]> =>
  tx
    .select({
      personId: recurringSharesTable.personId,
      userId: recurringSharesTable.userId,
      amount: recurringSharesTable.amount,
    })
    .from(recurringSharesTable)
    .innerJoin(peopleTable, eq(peopleTable.id, recurringSharesTable.personId))
    .where(
      and(
        eq(recurringSharesTable.ruleId, ruleId),
        eq(recurringSharesTable.status, "accepted"),
        isNotNull(recurringSharesTable.copyRuleId),
        // Still tagged as that user: otherwise the share has no one to owe it.
        eq(peopleTable.linkedUserId, recurringSharesTable.userId),
      ),
    );

/**
 * One occurrence of an expense rule the owner shares: the owner pays the
 * whole amount, so it's a split. The owner's own expense is only what's left
 * after the shares, and each sharer owes their share (person balances, chat).
 * A sharer's expense comes from their own copy rule, so the split's tagged
 * copy is marked `skipped` for them (no double count, even after a resync).
 * Returns the split id.
 */
export async function postSharedOccurrence(
  tx: TX,
  rule: SelectRecurringRule,
  date: string,
  shares: AcceptedShare[],
) {
  const owed = shares.reduce((a, s) => a + s.amount, 0);
  const [cat] = await tx
    .select({ name: categoriesTable.name })
    .from(categoriesTable)
    .where(eq(categoriesTable.id, rule.categoryId))
    .limit(1);
  const [split] = await tx
    .insert(splitsTable)
    .values({
      userId: rule.userId,
      description: rule.note?.trim() || cat?.name || "Recurring entry",
      total: rule.amount,
      date,
      method: "exact",
      categoryId: rule.categoryId,
      accountId: rule.accountId,
      bookId: rule.bookId,
      ownShare: "recorded",
    })
    .returning();
  const mine = rule.amount - owed;
  await tx.insert(splitSharesTable).values([
    { splitId: split!.id, personId: null, amount: mine, value: mine },
    ...shares.map((s) => ({
      splitId: split!.id,
      personId: s.personId,
      amount: s.amount,
      value: s.amount,
    })),
  ]);
  await splitService.syncOwnShare(tx, split!, mine);
  await tx
    .update(transactionsTable)
    .set({ recurringId: rule.id })
    .where(eq(transactionsTable.splitId, split!.id));
  await tx
    .insert(sharedSplitPrefsTable)
    .values(
      shares.map((s) => ({
        splitId: split!.id,
        userId: s.userId,
        decision: "skipped" as const,
      })),
    )
    .onConflictDoNothing();
  return split!.id;
}

/** Chat cards and "added you to a split" notices, after the posting commits. */
export async function announceSplits(ownerId: number, splitIds: number[]) {
  if (!splitIds.length) return;
  const [owner] = await db
    .select({
      id: usersTable.id,
      name: usersTable.name,
      username: usersTable.username,
    })
    .from(usersTable)
    .where(eq(usersTable.id, ownerId))
    .limit(1);
  for (const id of splitIds) {
    const after = await splitSnapshot(ownerId, id);
    if (!after) continue;
    if (owner) await notifySplitChange(owner, null, after);
    const [s] = await db
      .select({
        description: splitsTable.description,
        total: splitsTable.total,
      })
      .from(splitsTable)
      .where(eq(splitsTable.id, id));
    if (s) await postSplitCard(ownerId, id, "created", s);
  }
}

/** Posts every due occurrence of a rule up to today. Returns how many were posted. */
async function postDue(rule: SelectRecurringRule, upTo: string) {
  const splitIds: number[] = [];
  const posted = await db.transaction(async (tx) => {
    const [fresh] = await tx
      .select()
      .from(recurringRulesTable)
      .where(eq(recurringRulesTable.id, rule.id))
      .for("update");
    if (fresh?.status !== "active") return 0;

    const shares =
      fresh.type === "debit" ? await acceptedShares(tx, fresh.id) : [];
    const owed = shares.reduce((a, s) => a + s.amount, 0);
    // Shares above the total can't be a split; post it whole as before.
    const asSplit = shares.length > 0 && owed <= fresh.amount;
    if (shares.length && !asSplit)
      console.warn(
        `[recurring] rule ${fresh.id}: shares ${owed} exceed amount ${fresh.amount}`,
      );

    let next = fresh.nextRunDate;
    let posted = 0;
    const values: (typeof transactionsTable.$inferInsert)[] = [];
    while (
      next <= upTo &&
      (!fresh.endDate || next <= fresh.endDate) &&
      posted < 400
    ) {
      if (asSplit)
        splitIds.push(await postSharedOccurrence(tx, fresh, next, shares));
      else
        values.push({
          userId: fresh.userId,
          type: fresh.type,
          amount: fresh.amount,
          categoryId: fresh.categoryId,
          accountId: fresh.accountId,
          bookId: fresh.bookId,
          note: fresh.note,
          date: next,
          recurringId: fresh.id,
        });
      next = nextOccurrence(fresh.frequency, next, fresh.startDate);
      posted++;
    }
    if (values.length) await tx.insert(transactionsTable).values(values);
    const finished = !!fresh.endDate && next > fresh.endDate;
    await tx
      .update(recurringRulesTable)
      .set({
        nextRunDate: next,
        ...(finished && { status: "completed", completedAt: new Date() }),
      })
      .where(eq(recurringRulesTable.id, fresh.id));
    return posted;
  });
  await announceSplits(rule.userId, splitIds).catch((e) =>
    console.error(`[recurring] rule ${rule.id} split notices`, e),
  );
  return posted;
}

/** Active rules due by `now`, for one user or everyone (the daily run). */
const dueRulesQuery = variants((shape: "all" | "user") =>
  db
    .select()
    .from(recurringRulesTable)
    .where(
      and(
        eq(recurringRulesTable.status, "active"),
        lte(recurringRulesTable.nextRunDate, p("now")),
        shape === "user"
          ? eq(recurringRulesTable.userId, p("userId"))
          : undefined,
      ),
    )
    .prepare(`recurring_due_${shape}`),
);

class RecurringService {
  #timer: ReturnType<typeof setInterval> | null = null;

  async runDue(userId?: number) {
    const now = today();
    const rules = await dueRulesQuery(userId ? "user" : "all").execute({
      now,
      userId,
    });
    let total = 0;
    for (const rule of rules) {
      try {
        total += await postDue(rule, now);
      } catch (error) {
        console.error(`recurring rule ${rule.id} failed`, error);
      }
    }
    if (total) console.info(`[recurring] posted ${total} transaction(s)`);
    return total;
  }

  startSchedule() {
    if (this.#timer) return;
    this.runDue().catch(console.error);
    this.#timer = setInterval(
      () => this.runDue().catch(console.error),
      60 * 60 * 1000,
    );
    (this.#timer as { unref?: () => void }).unref?.();
  }
}

export const recurringService = new RecurringService();
