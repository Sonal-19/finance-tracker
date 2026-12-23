import { db } from "$/db";
import { clientColumns, p } from "$/db/prepared";
import {
  accountsTable,
  categoriesTable,
  type NotificationKind,
  notificationsTable,
  recurringRulesTable,
  remindersTable,
  type SelectReminder,
  usersTable,
} from "$/db/schema";
import { APP_TZ } from "$/env";
import { AppError } from "$/lib/errors";
import { amountOf, formatAmount } from "$/lib/utils/money";
import { channelForKind } from "$/lib/utils/push-channels";
import {
  addDaysTo,
  daysLeftText,
  dueSlot,
  MAX_DAYS_BEFORE,
  nextReminderDate,
  recurringSlots,
  zonedInstant,
} from "$/lib/utils/reminders";
import type {
  CreateReminder,
  UpdateReminder,
} from "$/lib/validations/reminder-validations";
import { and, asc, eq, lt, lte, ne, sql } from "drizzle-orm";

import { pushService } from "./push-service";

const CHECK_EVERY_MS = 60_000;
const M = remindersTable;
const R = recurringRulesTable;

const listQuery = db
  .select()
  .from(M)
  .where(eq(M.userId, p("userId")))
  // Active first, then by when they next go off.
  .orderBy(asc(ne(M.status, "active")), asc(M.nextAt))
  .prepare("reminder_list");

const ownedQuery = db.query.remindersTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("reminder_owned");

const remindingRulesQuery = db
  .select({ rule: R, category: categoriesTable.name })
  .from(R)
  .innerJoin(categoriesTable, eq(categoriesTable.id, R.categoryId))
  .where(
    and(
      eq(R.userId, p("userId")),
      eq(R.status, "active"),
      ne(R.reminder, "off"),
    ),
  )
  .orderBy(asc(R.nextRunDate))
  .prepare("reminder_rules");
/** Inbox entries older than this are cleared. */
const KEEP_DAYS = 90;

const localDate = (d: Date) =>
  d.toLocaleDateString("en-CA", { timeZone: APP_TZ });

const dayLabel = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

type Delivery = {
  userId: number;
  kind: NotificationKind;
  title: string;
  body: string;
  url: string;
  dedupeKey: string;
  recurringId?: number | null;
  reminderId?: number | null;
  /** Inbox only: a chat message about the same thing already pushes. */
  silent?: true;
};

/** Records a notification once (by `dedupeKey`) and pushes it. Returns
 * false when that slot already went out. */
export async function deliver(d: Delivery) {
  const [row] = await db
    .insert(notificationsTable)
    .values({
      userId: d.userId,
      kind: d.kind,
      title: d.title,
      body: d.body,
      url: d.url,
      dedupeKey: d.dedupeKey,
      recurringId: d.recurringId ?? null,
      reminderId: d.reminderId ?? null,
    })
    .onConflictDoNothing()
    .returning({ id: notificationsTable.id });
  if (!row) return false;
  if (d.silent) return true;
  await pushService
    .sendToUser(d.userId, [
      {
        title: d.title,
        body: d.body,
        tag: d.dedupeKey,
        url: d.url,
        channel: channelForKind(d.kind),
      },
    ])
    .catch((err) => console.error("[Reminders] push failed", err));
  return true;
}

/** The next time a custom reminder goes off after it fired at `at`, or
 * null when it doesn't repeat. Skips occurrences already in the past. */
export function followingAt(r: SelectReminder, at: Date, now: Date) {
  if (r.repeat === "once") return null;
  const anchor = Number(r.date.slice(8, 10));
  let date = localDate(at);
  let next: Date;
  let guard = 0;
  do {
    date = nextReminderDate(date, r.repeat, anchor);
    next = zonedInstant(date, r.time, APP_TZ);
  } while (next <= now && ++guard < 5000);
  return next;
}

/** First time a reminder goes off at or after now: its own date/time, or
 * for a repeating one already in the past, the next occurrence. */
function firstAt(r: Pick<SelectReminder, "date" | "time" | "repeat">) {
  const now = new Date();
  const at = zonedInstant(r.date, r.time, APP_TZ);
  if (at > now || r.repeat === "once") return at;
  return followingAt(r as SelectReminder, at, now) ?? at;
}

/**
 * Sends reminders every minute, for everyone, whether or not their app is
 * open: recurring rules before they post (`recurringSlots`), and the
 * user's own reminders when they're due. Every send lands in the inbox;
 * browsers with push turned on also get a notification.
 */
/** Active recurring rules with a reminder whose next run is within `horizon`. */
const dueRecurringQuery = db
  .select({
    rule: recurringRulesTable,
    category: categoriesTable.name,
    account: accountsTable.name,
  })
  .from(recurringRulesTable)
  .innerJoin(usersTable, eq(usersTable.id, recurringRulesTable.userId))
  .innerJoin(
    categoriesTable,
    eq(categoriesTable.id, recurringRulesTable.categoryId),
  )
  .innerJoin(accountsTable, eq(accountsTable.id, recurringRulesTable.accountId))
  .where(
    and(
      eq(recurringRulesTable.status, "active"),
      ne(recurringRulesTable.reminder, "off"),
      lte(recurringRulesTable.nextRunDate, p("horizon")),
      eq(usersTable.status, "active"),
      sql`(${recurringRulesTable.endDate} is null or ${recurringRulesTable.nextRunDate} <= ${recurringRulesTable.endDate})`,
    ),
  )
  .prepare("reminder_due_recurring");

const dueCustomQuery = db
  .select({ r: remindersTable })
  .from(remindersTable)
  .innerJoin(usersTable, eq(usersTable.id, remindersTable.userId))
  .where(
    and(
      eq(remindersTable.status, "active"),
      lte(remindersTable.nextAt, p("now")),
      eq(usersTable.status, "active"),
    ),
  )
  .prepare("reminder_due_custom");

class ReminderService {
  #running = false;
  #lastCleanup = 0;

  list(userId: number) {
    return listQuery.execute({ userId });
  }

  async create(userId: number, body: CreateReminder) {
    const nextAt = firstAt(body);
    if (body.repeat === "once" && nextAt <= new Date())
      throw new AppError(400, "Pick a time in the future");
    const [row] = await db
      .insert(M)
      .values({
        ...body,
        title: body.title.trim(),
        note: body.note?.trim() || null,
        userId,
        nextAt,
      })
      .returning(clientColumns(M));
    return row!;
  }

  /** A new time, or turning it back on, reschedules from now. */
  async update(userId: number, id: number, body: UpdateReminder) {
    const r = await ownedQuery.execute({ id, userId });
    if (!r) throw new AppError(404, "Reminder not found");
    const merged = {
      date: body.date ?? r.date,
      time: body.time ?? r.time,
      repeat: body.repeat ?? r.repeat,
    };
    const timing =
      merged.date !== r.date ||
      merged.time !== r.time ||
      merged.repeat !== r.repeat;
    const resume = body.status === "active" && r.status !== "active";
    const nextAt = timing || resume ? firstAt(merged) : r.nextAt;
    if ((timing || resume) && merged.repeat === "once" && nextAt <= new Date())
      throw new AppError(400, "Pick a time in the future");
    const [row] = await db
      .update(M)
      .set({
        ...merged,
        ...(body.title !== undefined && { title: body.title.trim() }),
        ...(body.note !== undefined && { note: body.note?.trim() || null }),
        nextAt,
        ...(body.status === "paused" &&
          r.status !== "paused" && { status: "paused", pausedAt: new Date() }),
        ...((resume || (timing && r.status === "done")) && {
          status: "active",
          pausedAt: null,
          doneAt: null,
        }),
      })
      .where(and(eq(M.id, r.id), eq(M.userId, userId)))
      .returning(clientColumns(M));
    return {
      reminder: row!,
      message:
        body.status === "paused"
          ? "Reminder paused"
          : resume
            ? "Reminder on again"
            : "Reminder saved",
    };
  }

  async remove(userId: number, id: number) {
    const [row] = await db
      .delete(M)
      .where(and(eq(M.id, id), eq(M.userId, userId)))
      .returning({ id: M.id });
    if (!row) throw new AppError(404, "Reminder not found");
  }

  /** Reminders coming up from recurring rules (next MAX_DAYS_BEFORE days). */
  async upcoming(userId: number) {
    const now = new Date();
    const horizon = addDaysTo(localDate(now), MAX_DAYS_BEFORE + 1);
    const rules = await remindingRulesQuery.execute({ userId });
    return rules
      .filter(
        ({ rule }) =>
          rule.nextRunDate <= horizon &&
          (!rule.endDate || rule.nextRunDate <= rule.endDate),
      )
      .map(({ rule, category }) => ({
        recurringId: rule.id,
        title: rule.note?.trim() || category,
        type: rule.type,
        amount: amountOf(rule.amount),
        runDate: rule.nextRunDate,
        reminder: rule.reminder,
        slots: recurringSlots(rule, rule.nextRunDate, APP_TZ)
          .filter((s) => s.at > now)
          .map((s) => ({ at: s.at, daysLeft: s.daysLeft })),
      }))
      .filter((r) => r.slots.length);
  }

  start() {
    const timer = setInterval(() => void this.runOnce(), CHECK_EVERY_MS);
    (timer as { unref?: () => void }).unref?.();
    setTimeout(() => void this.runOnce(), 5_000);
    console.info("[Reminders] scheduler started");
  }

  async runOnce(now = new Date()) {
    if (this.#running) return;
    this.#running = true;
    try {
      await this.#recurring(now);
      await this.#custom(now);
      if (now.getTime() - this.#lastCleanup > 60 * 60 * 1000) {
        this.#lastCleanup = now.getTime();
        await db
          .delete(notificationsTable)
          .where(
            lt(
              notificationsTable.createdAt,
              new Date(now.getTime() - KEEP_DAYS * 86_400_000),
            ),
          );
      }
    } catch (err) {
      console.error("[Reminders] run failed", err);
    } finally {
      this.#running = false;
    }
  }

  async #recurring(now: Date) {
    const _R = recurringRulesTable;
    // Nothing reminds further ahead than MAX_DAYS_BEFORE.
    const horizon = addDaysTo(localDate(now), MAX_DAYS_BEFORE + 1);
    const rules = await dueRecurringQuery.execute({ horizon });
    for (const { rule, category, account } of rules) {
      const slot = dueSlot(recurringSlots(rule, rule.nextRunDate, APP_TZ), now);
      if (!slot) continue;
      const what = rule.note?.trim() || category;
      const income = rule.type === "credit";
      await deliver({
        userId: rule.userId,
        kind: "recurring",
        recurringId: rule.id,
        url: "/recurring",
        dedupeKey: `rec:${rule.id}:${rule.nextRunDate}:${slot.date}`,
        title: `${what} ${income ? "arrives" : "is due"} ${daysLeftText(slot.daysLeft)}`,
        body: `${formatAmount(rule.amount)} ${income ? "income" : "expense"} on ${dayLabel(rule.nextRunDate)} · ${account}. It's added to your transactions automatically.`,
      }).catch((err) =>
        console.error(`[Reminders] recurring ${rule.id} failed`, err),
      );
    }
  }

  async #custom(now: Date) {
    const due = await dueCustomQuery.execute({ now });
    for (const { r } of due) {
      try {
        await deliver({
          userId: r.userId,
          kind: "reminder",
          reminderId: r.id,
          url: "/reminders",
          dedupeKey: `rem:${r.id}:${r.nextAt.toISOString()}`,
          title: `⏰ ${r.title}`,
          body: r.note?.trim() || "Your reminder",
        });
        const next = followingAt(r, r.nextAt, now);
        await db
          .update(remindersTable)
          .set(
            next
              ? { nextAt: next, lastSentAt: now }
              : { status: "done", doneAt: now, lastSentAt: now },
          )
          .where(eq(remindersTable.id, r.id));
      } catch (err) {
        console.error(`[Reminders] reminder ${r.id} failed`, err);
      }
    }
  }
}

export const reminderService = new ReminderService();
