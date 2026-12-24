import { db } from "$/db";
import { clientColumns } from "$/db/prepared";
import {
  notificationsTable,
  recurringRulesTable,
  remindersTable,
  type SelectReminder,
} from "$/db/schema";
import { APP_TZ } from "$/env";
import { AppError } from "$/lib/errors";
import { amountOf, formatAmount } from "$/lib/utils/money";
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
import { and, eq, lt } from "drizzle-orm";

import { dayLabel, deliver } from "./reminder-delivery";
import {
  dueCustomQuery,
  dueRecurringQuery,
  listQuery,
  M,
  ownedQuery,
  remindingRulesQuery,
} from "./reminder-queries";

const CHECK_EVERY_MS = 60_000;

const KEEP_DAYS = 90;

const localDate = (d: Date) =>
  d.toLocaleDateString("en-CA", { timeZone: APP_TZ });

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

function firstAt(r: Pick<SelectReminder, "date" | "time" | "repeat">) {
  const now = new Date();
  const at = zonedInstant(r.date, r.time, APP_TZ);
  if (at > now || r.repeat === "once") return at;
  return followingAt(r as SelectReminder, at, now) ?? at;
}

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
