import { db, type TX } from "$/db";
import { anyOf, p, variants } from "$/db/prepared";
import {
  attachmentsTable,
  categoriesTable,
  type OwnShareMode,
  peopleTable,
  type SelectSplit,
  sharedSplitPrefsTable,
  splitDisputesTable,
  splitGroupsTable,
  type SplitMethod,
  splitSharesTable as SS,
  splitsTable as S,
  transactionsTable as T,
  usersTable,
} from "$/db/schema";
import { AppError, isUniqueViolation } from "$/lib/errors";
import { amountOf, formatAmount } from "$/lib/utils/money";
import { editVerdict, staleEdit } from "$/lib/utils/sync";
import type {
  CreateSplit,
  ListSplitsQuery,
  UpdateSplit,
} from "$/lib/validations/split-validations";
import { and, desc, eq, inArray } from "drizzle-orm";

import { accountService } from "./account-service";
import { bookService } from "./book-service";
import { categoryService } from "./category-service";
import {
  billSnapshot,
  postSplitCard,
  postSplitEdit,
  splitRooms,
} from "./chat-service";
import { eventService } from "./event-service";
import { peopleService } from "./people-service";
import { splitBalanceService } from "./split-balance-service";
import { splitGroupService } from "./split-group-service";
import { notifySplitChange, splitSnapshot } from "./split-notify-service";
import { splitTaggingService } from "./split-tagging-service";

/** `personId: null` = the user themself. `value` meaning depends on the method. */
export type Participant = { personId: number | null; value?: number };

type ShareResult =
  | {
      ok: true;
      shares: {
        personId: number | null;
        amount: number;
        value: number | null;
      }[];
    }
  | { ok: false; message: string };

/** Spreads the leftover (from rounding) one by one over the first rows. */
function spreadRemainder(amounts: number[], total: number) {
  let diff = total - amounts.reduce((a, b) => a + b, 0);
  for (let i = 0; diff !== 0 && amounts.length; i = (i + 1) % amounts.length) {
    const step = diff > 0 ? 1 : -1;
    amounts[i] = (amounts[i] ?? 0) + step;
    diff -= step;
  }
  return amounts;
}

/** Splits `total` between participants; shares always add up exactly. Must match the web's `previewShares`. */
export function computeShares(
  total: number,
  method: SplitMethod,
  participants: Participant[],
): ShareResult {
  const n = participants.length;
  if (n === 0)
    return { ok: false, message: "Add at least one person to split with" };
  const seen = new Set(participants.map((x) => x.personId ?? "me"));
  if (seen.size !== n) return { ok: false, message: "Someone is listed twice" };

  const values = participants.map((x) => x.value ?? 0);
  let amounts: number[];
  switch (method) {
    case "equal":
      amounts = spreadRemainder(Array(n).fill(Math.floor(total / n)), total);
      break;
    case "exact": {
      amounts = values.map(Math.round);
      if (amounts.some((a) => a < 0))
        return { ok: false, message: "Amounts can't be negative" };
      const sum = amounts.reduce((a, b) => a + b, 0);
      if (sum !== total)
        return {
          ok: false,
          message: `Amounts add up to ${formatAmount(sum)} but the total is ${formatAmount(total)}`,
        };
      break;
    }
    case "percent": {
      const sum = values.reduce((a, b) => a + b, 0);
      if (values.some((v) => v < 0) || Math.abs(sum - 100) > 0.01)
        return {
          ok: false,
          message: `Percentages add up to ${+sum.toFixed(2)}%, not 100%`,
        };
      amounts = spreadRemainder(
        values.map((v) => Math.floor((total * v) / 100)),
        total,
      );
      break;
    }
    case "shares": {
      const sum = values.reduce((a, b) => a + b, 0);
      if (values.some((v) => v < 0) || sum <= 0)
        return { ok: false, message: "Give everyone a number of shares" };
      amounts = spreadRemainder(
        values.map((v) => Math.floor((total * v) / sum)),
        total,
      );
      break;
    }
  }
  return {
    ok: true,
    shares: participants.map((x, i) => ({
      personId: x.personId,
      amount: amounts[i] ?? 0,
      value: method === "equal" ? null : (values[i] ?? 0),
    })),
  };
}

const NOT_FOUND = "Split not found";

const getQuery = db.query.splitsTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("split_get");

const byClientIdQuery = db.query.splitsTable
  .findFirst({ where: { userId: p("userId"), clientId: p("clientId") } })
  .prepare("split_by_client_id");

const sourceTxnQuery = db.query.transactionsTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("split_source_txn");

const listQuery = variants((shape: "all" | "group") =>
  db
    .select()
    .from(S)
    .where(
      and(
        eq(S.userId, p("userId")),
        shape === "group" ? eq(S.groupId, p("groupId")) : undefined,
      ),
    )
    .orderBy(desc(S.date), desc(S.id))
    .limit(p("limit"))
    .prepare(`split_list_${shape}`),
);

const sharesQuery = db
  .select({
    splitId: SS.splitId,
    personId: SS.personId,
    amount: SS.amount,
    value: SS.value,
    name: peopleTable.name,
  })
  .from(SS)
  .leftJoin(peopleTable, eq(peopleTable.id, SS.personId))
  .where(anyOf(SS.splitId, "ids"))
  .orderBy(SS.id)
  .prepare("split_shares");

const groupsQuery = db
  .select()
  .from(splitGroupsTable)
  .where(anyOf(splitGroupsTable.id, "ids"))
  .prepare("split_groups_by_ids");

const categoriesQuery = db
  .select()
  .from(categoriesTable)
  .where(anyOf(categoriesTable.id, "ids"))
  .prepare("split_categories_by_ids");

const openDisputesQuery = db
  .select({
    splitId: splitDisputesTable.splitId,
    userId: splitDisputesTable.userId,
    name: usersTable.name,
    reason: splitDisputesTable.reason,
  })
  .from(splitDisputesTable)
  .innerJoin(usersTable, eq(usersTable.id, splitDisputesTable.userId))
  .where(
    and(
      anyOf(splitDisputesTable.splitId, "ids"),
      eq(splitDisputesTable.status, "open"),
    ),
  )
  .prepare("split_open_disputes");

/** Tagged people on the bill whose agreement it still waits for. */
const awaitingQuery = db
  .select({
    splitId: sharedSplitPrefsTable.splitId,
    userId: sharedSplitPrefsTable.userId,
    name: peopleTable.name,
  })
  .from(sharedSplitPrefsTable)
  .innerJoin(SS, eq(SS.splitId, sharedSplitPrefsTable.splitId))
  .innerJoin(
    peopleTable,
    and(
      eq(peopleTable.id, SS.personId),
      eq(peopleTable.linkedUserId, sharedSplitPrefsTable.userId),
    ),
  )
  .where(
    and(
      anyOf(sharedSplitPrefsTable.splitId, "ids"),
      eq(sharedSplitPrefsTable.decision, "awaiting"),
    ),
  )
  .prepare("split_awaiting");

const unique = <V>(xs: (V | null | undefined)[]) => [
  ...new Set(xs.filter((x): x is V => x != null)),
];

class SplitService {
  /**
   * Keeps exactly one debit transaction per split for the user's own share
   * (so reports and budgets count only what the user consumed), or none
   * when the user isn't in the split / chose not to record it.
   */
  async syncOwnShare(
    tx: TX,
    split: Pick<
      SelectSplit,
      | "id"
      | "userId"
      | "description"
      | "date"
      | "categoryId"
      | "accountId"
      | "eventId"
      | "bookId"
    > & { ownShare: OwnShareMode },
    myShare: number,
  ) {
    const accountId =
      split.accountId ?? (await accountService.defaultId(split.userId, tx));
    const bookId =
      split.bookId ?? (await bookService.defaultId(split.userId, tx));
    const [existing] = await tx
      .select()
      .from(T)
      .where(eq(T.splitId, split.id))
      .limit(1);
    const want =
      split.ownShare === "recorded" && myShare > 0 && split.categoryId !== null;
    if (!want) {
      if (existing) await tx.delete(T).where(eq(T.id, existing.id));
      return;
    }
    const values = {
      amount: myShare,
      categoryId: split.categoryId!,
      date: split.date,
      note: `Split: ${split.description}`,
      accountId,
      bookId,
      eventId: split.eventId,
    };
    if (existing) await tx.update(T).set(values).where(eq(T.id, existing.id));
    else
      await tx.insert(T).values({
        ...values,
        userId: split.userId,
        type: "debit",
        splitId: split.id,
      });
  }

  /** Splits with shares, names and the user's position in each. */
  async hydrate(userId: number, rows: SelectSplit[]) {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const groupIds = unique(rows.map((r) => r.groupId));
    const catIds = unique(rows.map((r) => r.categoryId));
    const [shares, payers, groups, cats, disputes, awaiting] =
      await Promise.all([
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
        /** Open disputes from tagged people (resolve them in the chat). */
        disputes: disputes
          .filter((d) => d.splitId === r.id)
          .map(({ splitId: _s, ...d }) => d),
        /** Tagged people who still have to agree before it counts with them. */
        awaiting: awaiting
          .filter((w) => w.splitId === r.id)
          .map(({ userId, name }) => ({ userId, name })),
        myShare: amountOf(myShare),
        /** + others owe the user this much from this bill, − the user owes the payer. */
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

  private async hydrateOne(userId: number, row: SelectSplit | undefined) {
    if (!row) return null;
    const [split] = await this.hydrate(userId, [row]);
    return split ?? null;
  }

  get(userId: number, id: number) {
    return getQuery
      .execute({ id, userId })
      .then((row) => this.hydrateOne(userId, row));
  }

  async mustGet(userId: number, id: number) {
    const split = await this.get(userId, id);
    if (!split) throw new AppError(404, NOT_FOUND);
    return split;
  }

  /** The saved split for a create the client already sent once, if any. */
  private async byClientId(userId: number, clientId?: string) {
    if (!clientId) return null;
    return this.hydrateOne(
      userId,
      await byClientIdQuery.execute({ userId, clientId }),
    );
  }

  async list(userId: number, { groupId, limit = 50 }: ListSplitsQuery) {
    const rows = await listQuery(groupId ? "group" : "all").execute({
      userId,
      groupId,
      limit,
    });
    return this.hydrate(userId, rows);
  }

  async summary(userId: number) {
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

  /** Ownership and share maths; the shares to write. */
  private async prepare(
    userId: number,
    body: Omit<CreateSplit, "clientId" | "fromTransactionId">,
  ) {
    const ids = unique([
      ...body.participants.map((x) => x.personId),
      body.paidByPersonId,
    ]);
    const owned = await peopleService.owned(userId, ids);
    if (owned.length !== ids.length)
      throw new AppError(400, "Unknown person in this split");
    const linked = unique(owned.map((x) => x.linkedUserId));
    if ((await splitTaggingService.blockedBy(userId, linked)).length)
      throw new AppError(
        400,
        "Someone in this split has blocked you from tagging them",
      );
    if (body.groupId && !(await splitGroupService.owned(userId, body.groupId)))
      throw new AppError(400, "Group not found");
    if (
      body.categoryId &&
      !(await categoryService.ownedDebit(userId, body.categoryId))
    )
      throw new AppError(400, "Pick an expense category");
    for (const r of [
      body.accountId
        ? await accountService.resolve(userId, body.accountId)
        : null,
      body.bookId ? await bookService.resolve(userId, body.bookId) : null,
      await eventService.resolve(userId, body.eventId),
    ])
      if (r && !r.ok) throw new AppError(400, r.message);

    const meIn = body.participants.some((x) => x.personId === null);
    if (body.paidByPersonId && !meIn)
      throw new AppError(
        400,
        "You're not part of this expense, so there's nothing to track",
      );
    if (
      !body.paidByPersonId &&
      !body.participants.some((x) => x.personId !== null)
    )
      throw new AppError(400, "Add at least one person to split with");
    const result = computeShares(body.total, body.method, body.participants);
    if (!result.ok) throw new AppError(400, result.message);
    return {
      shares: result.shares,
      myShare: result.shares.find((s) => s.personId === null)?.amount ?? 0,
    };
  }

  private announce(
    user: { id: number; name: string },
    id: number,
    before: Awaited<ReturnType<typeof splitSnapshot>>,
  ) {
    void splitSnapshot(user.id, id).then((after) =>
      notifySplitChange(user, before, after),
    );
  }

  private card(
    userId: number,
    id: number,
    s: { description: string; total: number },
  ) {
    void postSplitCard(userId, id, "created", {
      description: s.description,
      total: s.total,
    }).catch((e) => console.error("[Chat] split card", e));
  }

  /** Offline-safe (`clientId`). With `fromTransactionId`, that transaction becomes the user's share and its bills move along. */
  async create(user: { id: number; name: string }, body: CreateSplit) {
    const again = await this.byClientId(user.id, body.clientId);
    if (again) return again;
    const prep = await this.prepare(user.id, body);

    let accountId = body.accountId ?? null;
    let eventId = body.eventId ?? null;
    let bookId = body.bookId ?? null;
    if (body.fromTransactionId) {
      const src = await sourceTxnQuery.execute({
        id: body.fromTransactionId,
        userId: user.id,
      });
      if (src?.type !== "debit" || src.splitId)
        throw new AppError(400, "That transaction can't be split");
      // Keep the original transaction's account, event and book unless changed.
      if (body.accountId === undefined) accountId = src.accountId;
      if (body.eventId === undefined) eventId = src.eventId;
      if (body.bookId === undefined) bookId = src.bookId;
    }

    const id = await db
      .transaction(async (tx) => {
        const [split] = await tx
          .insert(S)
          .values({
            userId: user.id,
            groupId: body.groupId ?? null,
            description: body.description.trim(),
            total: body.total,
            date: body.date,
            paidByPersonId: body.paidByPersonId ?? null,
            method: body.method,
            categoryId: body.categoryId ?? null,
            ownShare: body.ownShare ?? "recorded",
            accountId,
            eventId,
            bookId,
            note: body.note?.trim() || null,
            clientId: body.clientId ?? null,
          })
          .returning();
        await tx
          .insert(SS)
          .values(prep.shares.map((s) => ({ ...s, splitId: split!.id })));
        const carried = body.fromTransactionId
          ? await tx
              .select({ id: attachmentsTable.id })
              .from(attachmentsTable)
              .where(
                and(
                  eq(attachmentsTable.transactionId, body.fromTransactionId),
                  eq(attachmentsTable.userId, user.id),
                ),
              )
          : [];
        if (body.fromTransactionId)
          await tx.delete(T).where(eq(T.id, body.fromTransactionId));
        await this.syncOwnShare(tx, split!, prep.myShare);
        if (carried.length) {
          const [share] = await tx
            .select({ id: T.id })
            .from(T)
            .where(and(eq(T.splitId, split!.id), eq(T.userId, user.id)))
            .limit(1);
          if (share)
            await tx
              .update(attachmentsTable)
              .set({ transactionId: share.id })
              .where(
                inArray(
                  attachmentsTable.id,
                  carried.map((c) => c.id),
                ),
              );
        }
        await splitTaggingService.applyModes(tx, split!, new Map());
        await splitTaggingService.syncCopies(tx, split!);
        return split!.id;
      })
      .catch(async (e) => {
        // The same create raced in twice: answer with the one that won.
        const won = isUniqueViolation(e)
          ? await this.byClientId(user.id, body.clientId)
          : null;
        if (won) return won.id;
        throw e;
      });
    this.announce(user, id, null);
    const made = await this.get(user.id, id);
    if (made) this.card(user.id, id, made);
    return made;
  }

  /** Latest edit wins (`editVerdict`); shares are rewritten whole. */
  async update(
    user: { id: number; name: string },
    id: number,
    body: UpdateSplit,
  ) {
    const existing = await this.mustGet(user.id, id);
    const verdict = editVerdict(existing.updatedAt, body);
    if (verdict === "stale") {
      const { message, data } = staleEdit(existing);
      throw new AppError(409, message, data);
    }
    const prep = await this.prepare(user.id, body);
    const at = new Date();
    const [before, bill, rooms] = await Promise.all([
      splitSnapshot(user.id, id),
      billSnapshot(id),
      splitRooms(user.id, id),
    ]);
    await db.transaction(async (tx) => {
      const terms = await splitTaggingService.termsOf(tx, id);
      const [split] = await tx
        .update(S)
        .set({
          groupId: body.groupId ?? null,
          description: body.description.trim(),
          total: body.total,
          date: body.date,
          paidByPersonId: body.paidByPersonId ?? null,
          method: body.method,
          categoryId: body.categoryId ?? null,
          ownShare: body.ownShare ?? "recorded",
          accountId: body.accountId ?? null,
          eventId: body.eventId ?? null,
          bookId: body.bookId ?? null,
          note: body.note?.trim() || null,
        })
        .where(eq(S.id, id))
        .returning();
      await tx.delete(SS).where(eq(SS.splitId, id));
      await tx
        .insert(SS)
        .values(prep.shares.map((s) => ({ ...s, splitId: id })));
      await this.syncOwnShare(tx, split!, prep.myShare);
      await splitTaggingService.applyModes(tx, split!, terms);
      await splitTaggingService.syncCopies(tx, split!);
    });
    this.announce(user, id, before);
    const saved = (await this.get(user.id, id))!;
    void postSplitEdit(user.id, id, { bill, rooms, at }).catch((e) =>
      console.error("[Chat] split card", e),
    );
    const overwrite = verdict === "overwrite";
    return {
      split: {
        ...saved,
        /** What this edit replaced when it won over a change made elsewhere. */
        replaced: overwrite ? existing : null,
      },
      message: overwrite
        ? "Split updated, replacing a change from another device"
        : "Split updated",
    };
  }

  /** Cascades to shares and to the user's share transaction. */
  async remove(user: { id: number; name: string }, id: number) {
    const before = await splitSnapshot(user.id, id);
    // Where its card goes, worked out while the split still exists.
    const rooms = before ? await splitRooms(user.id, id) : [];
    const [row] = await db
      .delete(S)
      .where(and(eq(S.id, id), eq(S.userId, user.id)))
      .returning();
    if (!row) throw new AppError(404, NOT_FOUND);
    void notifySplitChange(user, before, null);
    void postSplitCard(
      user.id,
      id,
      "deleted",
      { description: row.description, total: row.total },
      rooms,
    ).catch((e) => console.error("[Chat] split card", e));
  }
}

export const splitService = new SplitService();
