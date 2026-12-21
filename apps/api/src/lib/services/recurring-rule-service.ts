import { db } from "$/db";
import { p } from "$/db/prepared";
import { categoriesTable as C, recurringRulesTable as R } from "$/db/schema";
import { AppError } from "$/lib/errors";
import { amountOf } from "$/lib/utils/money";
import type {
  AcceptRuleShare,
  CreateRule,
  SetRuleShares,
  UpdateRule,
} from "$/lib/validations/recurring-validations";
import { and, asc, eq, sql } from "drizzle-orm";

import { accountService } from "./account-service";
import { bookService } from "./book-service";
import { categoryService } from "./category-service";
import { recurringService } from "./recurring-service";
import { OWNER_FIELDS, recurringShareService } from "./recurring-share-service";

const NOT_FOUND = "Rule not found";
type Owner = { id: number; name: string; username?: string | null };

const listQuery = db
  .select({
    rule: R,
    category: { id: C.id, name: C.name, icon: C.icon, color: C.color },
  })
  .from(R)
  .innerJoin(C, eq(C.id, R.categoryId))
  .where(eq(R.userId, p("userId")))
  .orderBy(sql`${R.status} <> 'active'`, asc(R.nextRunDate))
  .prepare("recurring_list");

const ownedQuery = db.query.recurringRulesTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("recurring_owned");

/** The reminder columns to store: the custom ones only for `custom`. */
function reminderColumns(
  body: Pick<
    UpdateRule,
    "reminder" | "reminderDaysBefore" | "reminderTime" | "reminderCadence"
  >,
) {
  if (body.reminder === undefined) return {};
  const custom = body.reminder === "custom";
  return {
    reminder: body.reminder,
    reminderDaysBefore: custom ? (body.reminderDaysBefore ?? 3) : null,
    reminderTime: custom ? (body.reminderTime ?? "09:00") : null,
    reminderCadence: custom ? (body.reminderCadence ?? "daily") : null,
  };
}

const check = <Res extends { ok: boolean; message?: string }>(r: Res) => {
  if (!r.ok) throw new AppError(400, r.message!);
  return r as Extract<Res, { ok: true }>;
};

const shareList = async (ruleId: number) =>
  (await recurringShareService.ofRules([ruleId])).map(
    ({ ruleId: _r, ...x }) => x,
  );

class RecurringRuleService {
  async list(userId: number) {
    const rows = await listQuery.execute({ userId });
    const ids = rows.map((r) => r.rule.id);
    const [shares, sources] = await Promise.all([
      recurringShareService.ofRules(ids),
      recurringShareService.sourcesOf(ids),
    ]);
    return rows.map(({ rule, category }) => {
      const src = sources.find((x) => x.copyRuleId === rule.id);
      return {
        ...rule,
        category,
        /** Who the user shares this rule with (their own rules only). */
        shares: shares
          .filter((x) => x.ruleId === rule.id)
          .map(({ ruleId: _r, ...x }) => x),
        /** Set on the user's copy of someone's shared rule: schedule, label and amount follow the owner. */
        sharedFrom: src
          ? {
              shareId: src.shareId,
              ownerName: src.ownerName,
              ownerUsername: src.ownerUsername,
              ownerAmount: amountOf(src.ownerAmount),
            }
          : null,
      };
    });
  }

  /** Rules other users shared with me, waiting for accept / decline. */
  incoming(userId: number) {
    return recurringShareService.incoming(userId);
  }

  private async owned(userId: number, id: number) {
    const rule = await ownedQuery.execute({ id, userId });
    if (!rule) throw new AppError(404, NOT_FOUND);
    return rule;
  }

  /** Posts any occurrences already due; returns the message. */
  async create(userId: number, body: CreateRule) {
    const [cat, account, book] = await Promise.all([
      categoryService.ofType(userId, body.categoryId, body.type),
      accountService.resolve(userId, body.accountId),
      bookService.resolve(userId, body.bookId),
    ]);
    check(cat);
    if (body.endDate && body.endDate < body.startDate)
      throw new AppError(400, "End date must be after start date");
    const {
      reminder: _r,
      reminderDaysBefore: _d,
      reminderTime: _t,
      reminderCadence: _c,
      ...rest
    } = body;
    const [row] = await db
      .insert(R)
      .values({
        ...rest,
        ...reminderColumns(body),
        accountId: check(account).id,
        bookId: check(book).id,
        note: body.note?.trim() || null,
        userId,
        nextRunDate: body.startDate,
      })
      .returning({ id: R.id });
    const posted = await recurringService.runDue(userId);
    return {
      /** The app attaches files to the new rule with it. */
      id: row!.id,
      posted,
      message: posted
        ? `Recurring rule added, ${posted} past entr${posted > 1 ? "ies" : "y"} posted`
        : "Recurring rule added",
    };
  }

  /**
   * A shared copy follows its owner: only where it's filed, its reminder and
   * pause/resume are the tagged user's. Changing the start date restarts the
   * schedule from there (future only).
   */
  async update(user: Owner, id: number, body: UpdateRule) {
    const rule = await this.owned(user.id, id);
    const copyOf = await recurringShareService.ofCopy(rule.id);
    if (copyOf) {
      const changed = OWNER_FIELDS.some((f) => {
        const v = body[f];
        if (v === undefined) return false;
        if (f === "note") return (v || null) !== (rule.note || null);
        return v !== rule[f];
      });
      if (changed)
        throw new AppError(
          400,
          "The amount, schedule and label follow the person who shared it",
        );
    } else if (
      body.type &&
      body.type !== rule.type &&
      (await recurringShareService.isShared(rule.id))
    )
      throw new AppError(
        400,
        "Stop sharing this rule before switching income / expense",
      );

    const type = body.type ?? rule.type;
    const categoryId = body.categoryId ?? rule.categoryId;
    check(await categoryService.ofType(user.id, categoryId, type));
    const accountId =
      body.accountId !== undefined
        ? check(await accountService.resolve(user.id, body.accountId)).id
        : undefined;
    const bookId =
      body.bookId !== undefined
        ? check(await bookService.resolve(user.id, body.bookId)).id
        : undefined;
    const restart = body.startDate && body.startDate !== rule.startDate;
    await db
      .update(R)
      .set({
        type,
        categoryId,
        ...(accountId !== undefined && { accountId }),
        ...(bookId !== undefined && { bookId }),
        ...(body.amount !== undefined && { amount: body.amount }),
        ...(body.note !== undefined && { note: body.note?.trim() || null }),
        ...(body.frequency && { frequency: body.frequency }),
        ...(body.endDate !== undefined && { endDate: body.endDate }),
        ...reminderColumns(body),
        ...(body.status &&
          body.status !== rule.status && {
            status: body.status,
            pausedAt: body.status === "paused" ? new Date() : null,
            completedAt: null,
          }),
        ...(restart && {
          startDate: body.startDate,
          nextRunDate: body.startDate,
        }),
      })
      .where(and(eq(R.id, rule.id), eq(R.userId, user.id)));
    if (!copyOf) {
      const after = await ownedQuery.execute({ id: rule.id, userId: user.id });
      if (after) await recurringShareService.syncOwnerEdit(user, rule, after);
    }
    await recurringService.runDue(user.id);
  }

  /** Shared with others: their copies pause and they're told. A copy: the owner is told this user left. */
  async remove(user: Owner, id: number) {
    const rule = await this.owned(user.id, id);
    await recurringShareService.endAllOf(user, rule);
    await recurringShareService.leave(user.id, rule.id);
    const [row] = await db
      .delete(R)
      .where(and(eq(R.id, id), eq(R.userId, user.id)))
      .returning({ id: R.id });
    if (!row) throw new AppError(404, NOT_FOUND);
  }

  /** Who the rule is shared with, as a whole list (see `setShares`). */
  async setShares(user: Owner, id: number, { shares }: SetRuleShares) {
    const rule = await this.owned(user.id, id);
    if (await recurringShareService.ofCopy(rule.id))
      throw new AppError(
        400,
        "This entry was shared with you, so only its owner can share it",
      );
    if (rule.status === "completed" && shares.length)
      throw new AppError(400, "This rule has ended");
    const invited = await recurringShareService.set(user, rule, shares);
    return {
      shares: await shareList(rule.id),
      message: invited
        ? `Shared · ${invited} invitation${invited > 1 ? "s" : ""} sent`
        : shares.length
          ? "Sharing updated"
          : "No longer shared",
    };
  }

  async accept(userId: number, shareId: number, body: AcceptRuleShare) {
    const account = check(await accountService.resolve(userId, body.accountId));
    const book = check(await bookService.resolve(userId, body.bookId));
    const ruleId = await recurringShareService.accept(userId, shareId, {
      categoryId: body.categoryId,
      accountId: account.id,
      bookId: book.id,
    });
    await recurringService.runDue(userId);
    return ruleId;
  }

  async decline(userId: number, shareId: number) {
    await recurringShareService.decline(userId, shareId);
  }
}

export const recurringRuleService = new RecurringRuleService();
