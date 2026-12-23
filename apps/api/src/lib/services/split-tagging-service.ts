import { db, type Executor, type TX } from "$/db";
import { anyOf, p } from "$/db/prepared";
import {
  categoriesTable as C,
  peopleTable,
  sharedCategoryRulesTable as RULES,
  sharedSplitPrefsTable as PREFS,
  splitDisputesTable,
  splitSharesTable,
  splitsTable,
  transactionsTable as T,
  userBlocksTable,
  usersTable,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import { amountOf } from "$/lib/utils/money";
import type { SplitDecision } from "$/lib/validations/split-validations";
import {
  and,
  desc,
  eq,
  inArray,
  isNotNull,
  notInArray,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { accountService } from "./account-service";
import { bookService } from "./book-service";
import { categoryService } from "./category-service";

export const SHARED_CATEGORY = {
  name: "Shared expenses",
  icon: "users",
  color: "#0d9488",
} as const;

/** How a tagged user's copy found its category: `picked` by them for that
 * split, a `remembered` rule, the `same_name` as the owner's, or
 * `unmatched` (it falls back to "Shared expenses" and the web asks). */
export type SharedCategoryMatch =
  "picked" | "remembered" | "same_name" | "unmatched";

type SplitRef = {
  id: number;
  userId: number;
  description: string;
  date: string;
  categoryId: number | null;
};

const source = alias(C, "source_category");
const mine = alias(C, "copy_category");

/** Splits other users tagged this user on, with their copy, pick and dispute. */
const sharedWithQuery = db
  .select({
    id: splitsTable.id,
    description: splitsTable.description,
    date: splitsTable.date,
    total: splitsTable.total,
    myShare: splitSharesTable.amount,
    ownerId: usersTable.id,
    ownerName: usersTable.name,
    ownerUsername: usersTable.username,
    dispute: splitDisputesTable.status,
    choice: PREFS.decision,
    copyId: T.id,
    picked: PREFS.categoryId,
    sourceCategory: {
      id: source.id,
      name: source.name,
      icon: source.icon,
      color: source.color,
    },
    category: {
      id: mine.id,
      name: mine.name,
      icon: mine.icon,
      color: mine.color,
    },
  })
  .from(splitSharesTable)
  .innerJoin(peopleTable, eq(peopleTable.id, splitSharesTable.personId))
  .innerJoin(splitsTable, eq(splitsTable.id, splitSharesTable.splitId))
  .innerJoin(usersTable, eq(usersTable.id, splitsTable.userId))
  .leftJoin(source, eq(source.id, splitsTable.categoryId))
  .leftJoin(
    T,
    and(eq(T.sharedSplitId, splitsTable.id), eq(T.userId, p("userId"))),
  )
  .leftJoin(mine, eq(mine.id, T.categoryId))
  .leftJoin(
    splitDisputesTable,
    and(
      eq(splitDisputesTable.splitId, splitsTable.id),
      eq(splitDisputesTable.userId, p("userId")),
    ),
  )
  .leftJoin(
    PREFS,
    and(eq(PREFS.splitId, splitsTable.id), eq(PREFS.userId, p("userId"))),
  )
  .where(eq(peopleTable.linkedUserId, p("userId")))
  .orderBy(desc(splitsTable.date), desc(splitsTable.id))
  .prepare("tagging_shared_with");

/** Which of these users blocked the owner. */
const blockedByQuery = db
  .select({ id: userBlocksTable.userId })
  .from(userBlocksTable)
  .where(
    and(
      eq(userBlocksTable.blockedUserId, p("ownerId")),
      anyOf(userBlocksTable.userId, "ids"),
    ),
  )
  .prepare("tagging_blocked_by");

/** A split this user is tagged on. */
const taggedSplitQuery = db
  .select({
    id: splitsTable.id,
    userId: splitsTable.userId,
    description: splitsTable.description,
    date: splitsTable.date,
    categoryId: splitsTable.categoryId,
    groupId: splitsTable.groupId,
    myShare: splitSharesTable.amount,
  })
  .from(splitsTable)
  .innerJoin(splitSharesTable, eq(splitSharesTable.splitId, splitsTable.id))
  .innerJoin(peopleTable, eq(peopleTable.id, splitSharesTable.personId))
  .where(
    and(eq(splitsTable.id, p("id")), eq(peopleTable.linkedUserId, p("userId"))),
  )
  .limit(1)
  .prepare("tagging_split");

class SplitTaggingService {
  /** The tagged user's "Shared expenses" debit category, created on first use. */
  async sharedCategoryId(tx: TX, userId: number) {
    const find = () =>
      tx
        .select({ id: C.id })
        .from(C)
        .where(
          and(
            eq(C.userId, userId),
            eq(C.type, "debit"),
            eq(C.name, SHARED_CATEGORY.name),
          ),
        )
        .limit(1);
    const [existing] = await find();
    if (existing) return existing.id;
    await tx
      .insert(C)
      .values({ ...SHARED_CATEGORY, userId, type: "debit" })
      .onConflictDoNothing();
    return (await find())[0]!.id;
  }

  /**
   * The tagged user's category for a split the owner filed under
   * `sourceCategoryId`: a rule they saved for it, else their own expense
   * category of the same name (any case), else none.
   */
  async matchCategory(
    ex: Executor,
    userId: number,
    sourceCategoryId: number | null,
  ): Promise<{ categoryId: number; match: SharedCategoryMatch } | null> {
    if (!sourceCategoryId) return null;
    const [rule] = await ex
      .select({ categoryId: RULES.categoryId })
      .from(RULES)
      .where(
        and(
          eq(RULES.userId, userId),
          eq(RULES.sourceCategoryId, sourceCategoryId),
        ),
      )
      .limit(1);
    if (rule) return { categoryId: rule.categoryId, match: "remembered" };
    const sourceName = sql`(select lower(trim(${C.name})) from ${C} where ${C.id} = ${sourceCategoryId})`;
    const [same] = await ex
      .select({ id: C.id })
      .from(C)
      .where(
        and(
          eq(C.userId, userId),
          eq(C.type, "debit"),
          sql`lower(trim(${C.name})) = ${sourceName}`,
        ),
      )
      .orderBy(C.id)
      .limit(1);
    return same ? { categoryId: same.id, match: "same_name" } : null;
  }

  /** Saves "their category X is my category Y" for the next splits. */
  async rememberCategory(
    ex: Executor,
    userId: number,
    sourceCategoryId: number,
    categoryId: number,
  ) {
    await ex
      .insert(RULES)
      .values({ userId, sourceCategoryId, categoryId })
      .onConflictDoUpdate({
        target: [RULES.userId, RULES.sourceCategoryId],
        set: { categoryId, createdAt: new Date() },
      });
  }

  /**
   * After a rule is saved, moves the user's other copies from that owner
   * category still in "Shared expenses" (and not picked by hand) to the new
   * category. Returns how many moved.
   */
  async refileFallbackCopies(
    tx: TX,
    userId: number,
    sourceCategoryId: number,
    categoryId: number,
  ) {
    const [fallback] = await tx
      .select({ id: C.id })
      .from(C)
      .where(
        and(
          eq(C.userId, userId),
          eq(C.type, "debit"),
          eq(C.name, SHARED_CATEGORY.name),
        ),
      )
      .limit(1);
    if (!fallback || fallback.id === categoryId) return 0;
    const rows = await tx
      .update(T)
      .set({ categoryId })
      .where(
        and(
          eq(T.userId, userId),
          eq(T.categoryId, fallback.id),
          // Spelled out: columns inside sql`` lose their table in an update.
          sql`"transactions"."shared_split_id" in (select s."id" from "splits" s where s."category_id" = ${sourceCategoryId})`,
          sql`not exists (select 1 from "shared_split_prefs" p where p."split_id" = "transactions"."shared_split_id" and p."user_id" = ${userId} and p."category_id" is not null)`,
        ),
      )
      .returning({ id: T.id });
    return rows.length;
  }

  /** What each tagged user is being asked to accept: their share and who
   * paid, by user id. */
  async termsOf(ex: Executor, splitId: number) {
    const rows = await ex
      .select({
        userId: peopleTable.linkedUserId,
        amount: splitSharesTable.amount,
        payer: splitsTable.paidByPersonId,
      })
      .from(splitSharesTable)
      .innerJoin(splitsTable, eq(splitsTable.id, splitSharesTable.splitId))
      .innerJoin(peopleTable, eq(peopleTable.id, splitSharesTable.personId))
      .where(
        and(
          eq(splitSharesTable.splitId, splitId),
          isNotNull(peopleTable.linkedUserId),
        ),
      );
    return new Map(
      rows.map((r) => [r.userId!, `${r.amount}:${r.payer ?? "owner"}`]),
    );
  }

  /**
   * Applies each tagged user's own setting for this owner (`people.split_mode`
   * in the tagged user's books) to a bill that is new to them. "Agree first"
   * also asks again when an edit changes their share or who paid, so nobody
   * is charged more than they agreed to. Run before `syncCopies`; `before` =
   * `termsOf` before the change (empty for a new bill).
   */
  async applyModes(
    tx: TX,
    split: { id: number; userId: number },
    before: Map<number, string>,
  ) {
    const now = await this.termsOf(tx, split.id);
    const ids = [...now].flatMap(([id, t]) => (before.get(id) === t ? [] : id));
    if (!ids.length) return;
    const modes = await tx
      .select({ userId: peopleTable.userId, mode: peopleTable.splitMode })
      .from(peopleTable)
      .where(
        and(
          eq(peopleTable.linkedUserId, split.userId),
          inArray(peopleTable.userId, ids),
          isNotNull(peopleTable.splitMode),
        ),
      );
    for (const { userId, mode } of modes) {
      const pref = { splitId: split.id, userId };
      if (mode === "agree")
        await tx
          .insert(PREFS)
          .values({ ...pref, decision: "awaiting" })
          .onConflictDoUpdate({
            target: [PREFS.splitId, PREFS.userId],
            set: { decision: "awaiting", decidedAt: new Date() },
          });
      else if (!before.has(userId))
        await tx
          .insert(PREFS)
          .values({ ...pref, decision: "added" })
          .onConflictDoNothing();
    }
  }

  /** Which of `linkedIds` have blocked `ownerId` from tagging them. */
  async blockedBy(ownerId: number, linkedIds: number[]) {
    if (!linkedIds.length) return [];
    const rows = await blockedByQuery.execute({ ownerId, ids: linkedIds });
    return rows.map((r) => r.id);
  }

  /**
   * Keeps each tagged user's own copy of the split in step: one debit
   * transaction (`shared_split_id`) for their share when they want it (their
   * per-split decision, else their `tagged_expenses` setting), none otherwise.
   * A new copy goes to `matchCategory`'s pick, else "Shared expenses". An
   * existing copy only has amount/date/note refreshed, so a category or
   * account they changed sticks. `onlyUserId` refreshes one user;
   * `categoryId` (theirs) moves that user's copy to a category they picked.
   */
  async syncCopies(
    tx: TX,
    split: SplitRef,
    onlyUserId?: number,
    categoryId?: number,
  ) {
    const tagged = await tx
      .select({
        userId: usersTable.id,
        mode: usersTable.taggedExpenses,
        amount: splitSharesTable.amount,
        decision: PREFS.decision,
        picked: PREFS.categoryId,
      })
      .from(splitSharesTable)
      .innerJoin(peopleTable, eq(peopleTable.id, splitSharesTable.personId))
      .innerJoin(usersTable, eq(usersTable.id, peopleTable.linkedUserId))
      .leftJoin(
        PREFS,
        and(eq(PREFS.splitId, split.id), eq(PREFS.userId, usersTable.id)),
      )
      .where(eq(splitSharesTable.splitId, split.id));

    // People removed from the split lose their copy.
    if (!onlyUserId) {
      const ids = tagged.map((t) => t.userId);
      await tx
        .delete(T)
        .where(
          and(
            eq(T.sharedSplitId, split.id),
            ids.length ? notInArray(T.userId, ids) : undefined,
          ),
        );
    }

    for (const t of tagged) {
      if (onlyUserId && t.userId !== onlyUserId) continue;
      const [existing] = await tx
        .select({ id: T.id })
        .from(T)
        .where(and(eq(T.sharedSplitId, split.id), eq(T.userId, t.userId)))
        .limit(1);
      const add = t.decision ? t.decision === "added" : t.mode === "auto";
      if (!add || t.amount <= 0) {
        if (existing) await tx.delete(T).where(eq(T.id, existing.id));
        continue;
      }
      const values = {
        amount: t.amount,
        date: split.date,
        note: `Split: ${split.description}`,
        ...(categoryId && onlyUserId === t.userId && { categoryId }),
      };
      if (existing) {
        await tx.update(T).set(values).where(eq(T.id, existing.id));
        continue;
      }
      await tx.insert(T).values({
        ...values,
        userId: t.userId,
        type: "debit",
        categoryId:
          values.categoryId ??
          t.picked ??
          (await this.matchCategory(tx, t.userId, split.categoryId))
            ?.categoryId ??
          (await this.sharedCategoryId(tx, t.userId)),
        accountId: await accountService.defaultId(t.userId, tx),
        bookId: await bookService.defaultId(t.userId, tx),
        sharedSplitId: split.id,
      });
    }
  }

  /** Splits other users tagged me on (read-only): whether my copy is booked, where, and its category. */
  async sharedWith(userId: number) {
    const rows = await sharedWithQuery.execute({ userId });
    // One lookup per owner category, however many splits use it.
    const matches = new Map<
      number,
      Awaited<ReturnType<typeof this.matchCategory>>
    >();
    for (const r of rows) {
      const id = r.sourceCategory?.id;
      if (id && !matches.has(id))
        matches.set(id, await this.matchCategory(db, userId, id));
    }
    return rows.map(({ copyId, total, myShare, picked, choice, ...r }) => {
      const found = r.sourceCategory ? matches.get(r.sourceCategory.id) : null;
      const match: SharedCategoryMatch = picked
        ? "picked"
        : (found?.match ?? "unmatched");
      return {
        ...r,
        total: amountOf(total),
        myShare: amountOf(myShare),
        /** `awaiting` = I asked to agree first and haven't: it doesn't count yet. */
        agreement:
          choice === "awaiting" ? ("awaiting" as const) : ("counted" as const),
        /** Whether my share is booked as an expense in my own books. */
        decision: copyId !== null ? ("added" as const) : ("skipped" as const),
        /** My category for it: my pick, a remembered rule, the same name as theirs, or `unmatched` (ask me). */
        categoryMatch: match,
        suggestedCategoryId: picked ?? found?.categoryId ?? null,
      };
    });
  }

  /** Add or skip my copy (either one also agrees to a bill that was waiting
   * for me; `agreed` says it was); `remember: "always"` also files their future splits in that category here. */
  async decide(userId: number, splitId: number, body: SplitDecision) {
    const [split] = await taggedSplitQuery.execute({ id: splitId, userId });
    if (!split) throw new AppError(404, "Split not found");
    const category = body.categoryId
      ? await categoryService.ownedDebit(userId, body.categoryId)
      : undefined;
    if (body.categoryId && !category)
      throw new AppError(400, "Pick one of your expense categories");
    const always = body.remember === "always" && !!category;
    if (always && !split.categoryId)
      throw new AppError(
        400,
        "This split has no category of theirs to remember",
      );
    let moved = 0;
    let agreed = false;
    await db.transaction(async (tx) => {
      const [was] = await tx
        .select({ decision: PREFS.decision })
        .from(PREFS)
        .where(and(eq(PREFS.splitId, split.id), eq(PREFS.userId, userId)))
        .for("update");
      agreed = was?.decision === "awaiting";
      await tx
        .insert(PREFS)
        .values({
          splitId: split.id,
          userId,
          decision: body.decision,
          categoryId: category?.id ?? null,
        })
        .onConflictDoUpdate({
          target: [PREFS.splitId, PREFS.userId],
          set: {
            decision: body.decision,
            decidedAt: new Date(),
            ...(category && { categoryId: category.id }),
          },
        });
      await this.syncCopies(tx, split, userId, category?.id);
      if (always && category && split.categoryId) {
        await this.rememberCategory(tx, userId, split.categoryId, category.id);
        moved = await this.refileFallbackCopies(
          tx,
          userId,
          split.categoryId,
          category.id,
        );
      }
    });
    const where = category ? ` under ${category.name}` : "";
    const message =
      body.decision !== "added"
        ? agreed
          ? "Agreed. It's not in your expenses"
          : "Removed from your expenses"
        : `${agreed ? "Agreed and added" : "Added"} to your expenses${where}${moved ? ` (and moved ${moved} more like it)` : ""}`;
    return { agreed, split, message };
  }
}

export const splitTaggingService = new SplitTaggingService();
