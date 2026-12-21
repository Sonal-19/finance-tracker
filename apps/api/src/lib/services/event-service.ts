import { db } from "$/db";
import { clientColumns, p } from "$/db/prepared";
import {
  categoriesTable as C,
  eventsTable as E,
  type SelectEvent,
  transactionsTable as T,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import { amountOf } from "$/lib/utils/money";
import { today } from "$/lib/utils/period";
import type {
  CreateEvent,
  UpdateEvent,
} from "$/lib/validations/event-validations";
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";

const NOT_FOUND = "Event not found";

const spent = sql<string>`coalesce(sum(${T.amount}) filter (where ${T.type} = 'debit'), 0)`;
const received = sql<string>`coalesce(sum(${T.amount}) filter (where ${T.type} = 'credit'), 0)`;
const count = sql<number>`count(*)::int`;
const inEvent = and(eq(T.userId, p("userId")), eq(T.eventId, p("eventId")));

const listQuery = db
  .select()
  .from(E)
  .where(eq(E.userId, p("userId")))
  .orderBy(
    sql`${E.activeSince} is null`,
    desc(sql`coalesce(${E.startDate}, ${E.createdAt}::date)`),
  )
  .prepare("event_list");

// Driven from the user's events so each one is a short index range.
const listTotalsQuery = db
  .select({ eventId: E.id, spent, received, count })
  .from(E)
  .innerJoin(T, and(eq(T.eventId, E.id), eq(T.userId, p("userId"))))
  .where(eq(E.userId, p("userId")))
  .groupBy(E.id)
  .prepare("event_list_totals");

const ownedQuery = db.query.eventsTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("event_owned");

const idQuery = db.query.eventsTable
  .findFirst({
    where: { id: p("id"), userId: p("userId") },
    columns: { id: true },
  })
  .prepare("event_id");

const totalsQuery = db
  .select({ spent, received, count })
  .from(T)
  .where(inEvent)
  .prepare("event_totals");

const byCategoryQuery = db
  .select({
    id: C.id,
    name: C.name,
    icon: C.icon,
    color: C.color,
    total: sql<string>`sum(${T.amount})`,
    count,
  })
  .from(T)
  .innerJoin(C, eq(C.id, T.categoryId))
  .where(and(inEvent, eq(T.type, "debit")))
  .groupBy(C.id)
  .orderBy(desc(sql`sum(${T.amount})`))
  .prepare("event_by_category");

const byDayQuery = db
  .select({ date: T.date, spent })
  .from(T)
  .where(inEvent)
  .groupBy(T.date)
  .orderBy(T.date)
  .prepare("event_by_day");

type Totals = { spent: string; received: string; count: number };
const serialize = (e: SelectEvent, s?: Totals) => {
  const now = today();
  return {
    ...e,
    spent: amountOf(s?.spent),
    received: amountOf(s?.received),
    count: s?.count ?? 0,
    status:
      e.startDate && e.startDate > now
        ? ("upcoming" as const)
        : e.endDate && e.endDate < now
          ? ("past" as const)
          : ("ongoing" as const),
  };
};

const datesInOrder = (start?: string | null, end?: string | null) => {
  if (start && end && end < start)
    throw new AppError(400, "End date must be after the start date");
};

class EventService {
  /** The user's event, or no event for null / undefined. */
  async resolve(userId: number, eventId?: number | null) {
    if (!eventId) return { ok: true as const, id: null };
    const e = await idQuery.execute({ id: eventId, userId });
    return e
      ? { ok: true as const, id: e.id }
      : { ok: false as const, message: NOT_FOUND };
  }

  private deactivate(userId: number) {
    return db
      .update(E)
      .set({ activeSince: null })
      .where(and(eq(E.userId, userId), isNotNull(E.activeSince)));
  }

  /** One active event per user: new transactions default to it. */
  private async activate(userId: number, id: number) {
    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(E)
        .set({ activeSince: null })
        .where(and(eq(E.userId, userId), isNotNull(E.activeSince)));
      await tx
        .update(E)
        .set({ activeSince: now })
        .where(and(eq(E.id, id), eq(E.userId, userId)));
    });
    return now;
  }

  private async owned(userId: number, id: number) {
    const event = await ownedQuery.execute({ id, userId });
    if (!event) throw new AppError(404, NOT_FOUND);
    return event;
  }

  async list(userId: number) {
    const [events, totals] = await Promise.all([
      listQuery.execute({ userId }),
      listTotalsQuery.execute({ userId }),
    ]);
    // An active event past its end date stops auto-tagging; the only write a list read makes.
    const now = today();
    const expired = events.find(
      (e) => e.activeSince && e.endDate && e.endDate < now,
    );
    if (expired) {
      await this.deactivate(userId);
      expired.activeSince = null;
    }
    const byEvent = new Map(totals.map((x) => [x.eventId, x]));
    return events.map((e) => serialize(e, byEvent.get(e.id)));
  }

  async detail(userId: number, id: number) {
    const event = await this.owned(userId, id);
    const args = { userId, eventId: id };
    const [[totals], byCategory, byDay] = await Promise.all([
      totalsQuery.execute(args),
      byCategoryQuery.execute(args),
      byDayQuery.execute(args),
    ]);
    return {
      event: serialize(event, totals),
      byCategory: byCategory.map((c) => ({ ...c, total: amountOf(c.total) })),
      byDay: byDay.map((d) => ({ date: d.date, spent: amountOf(d.spent) })),
    };
  }

  async create(userId: number, { activation, budget, ...rest }: CreateEvent) {
    datesInOrder(rest.startDate, rest.endDate);
    const [row] = await db
      .insert(E)
      .values({
        ...rest,
        name: rest.name.trim(),
        note: rest.note?.trim() || null,
        budget: budget || null,
        userId,
      })
      .returning(clientColumns(E));
    const active = activation === "active";
    const activeSince = active ? await this.activate(userId, row!.id) : null;
    return {
      event: { ...row!, activeSince },
      message: active
        ? `${row!.name} created and active`
        : `${row!.name} created`,
    };
  }

  /** Returns the message for what changed. */
  async update(
    userId: number,
    id: number,
    { activation, budget, ...rest }: UpdateEvent,
  ) {
    const event = await this.owned(userId, id);
    datesInOrder(
      rest.startDate !== undefined ? rest.startDate : event.startDate,
      rest.endDate !== undefined ? rest.endDate : event.endDate,
    );
    if (Object.keys(rest).length || budget !== undefined)
      await db
        .update(E)
        .set({
          ...rest,
          ...(rest.name && { name: rest.name.trim() }),
          ...(rest.note !== undefined && { note: rest.note?.trim() || null }),
          ...(budget !== undefined && { budget: budget || null }),
        })
        .where(and(eq(E.id, id), eq(E.userId, userId)));
    if (activation === "active" && !event.activeSince)
      await this.activate(userId, id);
    if (activation === "inactive" && event.activeSince)
      await this.deactivate(userId);
    if (activation === "active")
      return `${event.name} is active — new transactions will be tagged to it`;
    if (activation === "inactive") return `${event.name} is no longer active`;
    return "Event updated";
  }

  async remove(userId: number, id: number) {
    const [row] = await db
      .delete(E)
      .where(and(eq(E.id, id), eq(E.userId, userId)))
      .returning({ id: E.id });
    if (!row) throw new AppError(404, NOT_FOUND);
  }
}

export const eventService = new EventService();
