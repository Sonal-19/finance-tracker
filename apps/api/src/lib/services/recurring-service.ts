import { and, eq, lte } from "drizzle-orm";
import { db } from "$/db";
import { p, variants } from "$/db/prepared";
import {
  type Frequency,
  recurringRulesTable,
  type SelectRecurringRule,
  transactionsTable,
} from "$/db/schema";
import { addDays, addMonths, today } from "$/lib/utils/period";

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

/** Posts every due occurrence of a rule up to today. Returns how many were posted. */
async function postDue(rule: SelectRecurringRule, upTo: string) {
  return db.transaction(async (tx) => {
    const [fresh] = await tx
      .select()
      .from(recurringRulesTable)
      .where(eq(recurringRulesTable.id, rule.id))
      .for("update");
    if (fresh?.status !== "active") return 0;

    let next = fresh.nextRunDate;
    let posted = 0;
    const values: (typeof transactionsTable.$inferInsert)[] = [];
    while (
      next <= upTo &&
      (!fresh.endDate || next <= fresh.endDate) &&
      posted < 400
    ) {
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
