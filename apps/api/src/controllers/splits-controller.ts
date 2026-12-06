import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import Elysia, { t } from "elysia";
import { db } from "$/db";
import {
  attachmentsTable,
  categoriesTable,
  ownShareModes,
  peopleTable,
  personRelations,
  settlementClaimsTable,
  settlementDirections,
  settlementsTable,
  sharedSplitDecisions,
  sharedSplitPrefsTable,
  splitDisputesTable,
  splitGroupMembersTable,
  splitGroupsTable,
  splitMethods,
  splitSharesTable,
  splitsTable,
  transactionsTable,
  usersTable,
} from "$/db/schema";
import { isUniqueViolation } from "$/lib/errors";
import { accountService } from "$/lib/services/account-service";
import { bookService } from "$/lib/services/book-service";
import {
  markSettlementCardsRemoved,
  postSettlementCard,
  postSplitCard,
  sharesGroup,
  splitRooms,
} from "$/lib/services/chat-service";
import { eventService } from "$/lib/services/event-service";
import { rateLimitService } from "$/lib/services/rate-limit-service";
import {
  endSharesOf,
  sharesOfPerson,
} from "$/lib/services/recurring-share-service";
import {
  notifySplitChange,
  notifyTagged,
  splitSnapshot,
} from "$/lib/services/split-notify-service";
import {
  balanceInRupees,
  combinedBalances,
  computeShares,
  matchSharedCategory,
  ownedDebitCategory,
  ownedGroup,
  ownedPeople,
  refileFallbackCopies,
  rememberSharedCategory,
  type SharedCategoryMatch,
  syncSharedTransactions,
  syncShareTransaction,
  usersBlocking,
} from "$/lib/services/split-service";
import {
  normalizeUsername,
  usernameService,
} from "$/lib/services/username-service";
import { fail, ok } from "$/lib/utils";
import { amountOf, formatAmount } from "$/lib/utils/money";
import { today } from "$/lib/utils/period";
import { tEnum } from "$/lib/utils/schema";
import { editVerdict, staleEdit, tClientId, tSyncMeta } from "$/lib/utils/sync";
import { protectedUser } from "$/pre-processor";

const tDate = t.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" });
const tId = t.Object({ id: t.Numeric() });

function isFkViolation(e: unknown) {
  const err = e as {
    code?: string;
    errno?: string;
    cause?: { code?: string; errno?: string };
  };
  return [err.code, err.errno, err.cause?.code, err.cause?.errno].includes(
    "23503",
  );
}

/* ============================ splits: read helpers ============================ */

type SplitRow = typeof splitsTable.$inferSelect;

/** Splits with shares, names and the user's position in each. */
async function hydrateSplits(userId: number, rows: SplitRow[]) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const shares = await db
    .select({
      splitId: splitSharesTable.splitId,
      personId: splitSharesTable.personId,
      amount: splitSharesTable.amount,
      value: splitSharesTable.value,
      name: peopleTable.name,
    })
    .from(splitSharesTable)
    .leftJoin(peopleTable, eq(peopleTable.id, splitSharesTable.personId))
    .where(inArray(splitSharesTable.splitId, ids))
    .orderBy(splitSharesTable.id);
  const personIds = [
    ...new Set(
      rows.map((r) => r.paidByPersonId).filter((x): x is number => !!x),
    ),
  ];
  const groupIds = [
    ...new Set(rows.map((r) => r.groupId).filter((x): x is number => !!x)),
  ];
  const catIds = [
    ...new Set(rows.map((r) => r.categoryId).filter((x): x is number => !!x)),
  ];
  const [payers, groups, cats, disputes] = await Promise.all([
    ownedPeople(userId, personIds),
    groupIds.length
      ? db
          .select()
          .from(splitGroupsTable)
          .where(inArray(splitGroupsTable.id, groupIds))
      : [],
    catIds.length
      ? db
          .select()
          .from(categoriesTable)
          .where(inArray(categoriesTable.id, catIds))
      : [],
    db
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
          inArray(splitDisputesTable.splitId, ids),
          eq(splitDisputesTable.status, "open"),
        ),
      ),
  ]);

  return rows.map((r) => {
    const mine = shares.filter((s) => s.splitId === r.id);
    const myShare = mine.find((s) => s.personId === null)?.amount ?? 0;
    const payer = payers.find((p) => p.id === r.paidByPersonId);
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

/* ============================ people ============================ */

const tUsername = t.Object({ username: t.String({ maxLength: 40 }) });

/** Splits this person has a share in (the ones a tagged user sees). */
const personSplitIds = (personId: number) =>
  db
    .select({ id: splitSharesTable.splitId })
    .from(splitSharesTable)
    .where(eq(splitSharesTable.personId, personId));

/**
 * Bills and payments a linked user recorded in their own books with the
 * person there who stands for `userId`, as `userId`'s person page lists
 * them: `effect` > 0 = they owe `userId` (the rules of `personBalances`,
 * seen from the other side).
 */
async function counterpartActivity(userId: number, otherId: number) {
  const [them] = await db
    .select({ id: peopleTable.id, ownerName: usersTable.name })
    .from(peopleTable)
    .innerJoin(usersTable, eq(usersTable.id, peopleTable.userId))
    .where(
      and(
        eq(peopleTable.userId, otherId),
        eq(peopleTable.linkedUserId, userId),
      ),
    )
    .limit(1);
  if (!them) return [];
  const [splits, shares, settlements] = await Promise.all([
    db
      .select({
        split: splitsTable,
        group: { name: splitGroupsTable.name },
        payerName: peopleTable.name,
      })
      .from(splitsTable)
      .leftJoin(splitGroupsTable, eq(splitGroupsTable.id, splitsTable.groupId))
      .leftJoin(peopleTable, eq(peopleTable.id, splitsTable.paidByPersonId))
      .where(
        and(
          eq(splitsTable.userId, otherId),
          or(
            eq(splitsTable.paidByPersonId, them.id),
            inArray(splitsTable.id, personSplitIds(them.id)),
          ),
        ),
      ),
    db
      .select({
        splitId: splitSharesTable.splitId,
        personId: splitSharesTable.personId,
        amount: splitSharesTable.amount,
      })
      .from(splitSharesTable)
      .innerJoin(splitsTable, eq(splitsTable.id, splitSharesTable.splitId))
      .where(
        and(
          eq(splitsTable.userId, otherId),
          or(
            sql`${splitSharesTable.personId} is null`,
            eq(splitSharesTable.personId, them.id),
          ),
        ),
      ),
    db
      .select()
      .from(settlementsTable)
      .where(
        and(
          eq(settlementsTable.userId, otherId),
          eq(settlementsTable.personId, them.id),
        ),
      ),
  ]);
  const shareOf = (splitId: number, personId: number | null) =>
    shares.find((x) => x.splitId === splitId && x.personId === personId)
      ?.amount ?? 0;
  return [
    ...splits.map(({ split: sp, group, payerName }) => {
      const myShare = shareOf(sp.id, them.id);
      const theirShare = shareOf(sp.id, null);
      // They paid: I owe my share. I paid (their person for me): they owe
      // their own share. A third person paid: no effect between us.
      const effect =
        sp.paidByPersonId === null
          ? -myShare
          : sp.paidByPersonId === them.id
            ? theirShare
            : 0;
      return {
        kind: "theirSplit" as const,
        key: `t${sp.id}`,
        date: sp.date,
        effect: amountOf(effect),
        theirSplit: {
          id: sp.id,
          description: sp.description,
          total: amountOf(sp.total),
          myShare: amountOf(myShare),
          group: group?.name ?? null,
          paidBy:
            sp.paidByPersonId === null
              ? them.ownerName
              : sp.paidByPersonId === them.id
                ? null
                : (payerName ?? "Someone"),
        },
      };
    }),
    ...settlements.map((st) => ({
      kind: "settlement" as const,
      key: `q${st.id}`,
      date: st.date,
      // Their "received" (from me) is my "paid", and the other way round.
      effect:
        st.direction === "received"
          ? amountOf(st.amount)
          : -amountOf(st.amount),
      settlement: {
        ...st,
        direction: (st.direction === "received" ? "paid" : "received") as
          | "paid"
          | "received",
        amount: amountOf(st.amount),
        recordedBy: "them" as "me" | "them",
      },
    })),
  ];
}

/** The platform user behind an exact @username, if this user may tag them. */
async function findTaggable(userId: number, username: string) {
  if (!rateLimitService.hit(`tag:${userId}`, 30, 60_000))
    return {
      ok: false as const,
      code: 429 as const,
      message: "Too many lookups. Try again shortly.",
    };
  // Same message for unknown and blocked: don't reveal who blocked whom.
  const notFound = {
    ok: false as const,
    code: 404 as const,
    message: "No user found with that username",
  };
  const id = usernameService.findUserId(
    normalizeUsername(username.trim().replace(/^@/, "")),
  );
  if (id === null) return notFound;
  if (id === userId)
    return {
      ok: false as const,
      code: 400 as const,
      message: "You can't tag yourself",
    };
  if ((await usersBlocking(userId, [id])).length) return notFound;
  const [target] = await db
    .select({ name: usersTable.name, username: usersTable.username })
    .from(usersTable)
    .where(eq(usersTable.id, id))
    .limit(1);
  if (!target) return notFound;
  return { ok: true as const, id, target };
}

const personBody = t.Object({
  name: t.String({ minLength: 1, maxLength: 60 }),
  phone: t.Optional(t.Nullable(t.String({ maxLength: 20 }))),
  email: t.Optional(t.Nullable(t.String({ maxLength: 254 }))),
  relation: tEnum(personRelations),
});

const peopleController = new Elysia({
  name: "people_controller",
  prefix: "/people",
})
  .use(protectedUser)
  .get("/", async ({ user }) => {
    const [rows, balances, claims] = await Promise.all([
      db
        .select({ person: peopleTable, username: usersTable.username })
        .from(peopleTable)
        .leftJoin(usersTable, eq(usersTable.id, peopleTable.linkedUserId))
        .where(eq(peopleTable.userId, user.id))
        .orderBy(peopleTable.name),
      combinedBalances(user.id),
      // "I've paid" reports from their links, waiting for the user.
      db
        .select({
          personId: settlementClaimsTable.personId,
          count: sql<number>`count(*)::int`,
        })
        .from(settlementClaimsTable)
        .where(
          and(
            eq(settlementClaimsTable.userId, user.id),
            eq(settlementClaimsTable.status, "pending"),
          ),
        )
        .groupBy(settlementClaimsTable.personId),
    ]);
    return ok(
      rows.map(({ person: p, username }) => ({
        ...p,
        username,
        balance: balanceInRupees(balances.get(p.id)),
        pendingClaims: claims.find((c) => c.personId === p.id)?.count ?? 0,
      })),
    );
  })
  .get(
    "/:id",
    async ({ user, params, status }) => {
      const [person] = await ownedPeople(user.id, [params.id]);
      if (!person) return status(404, fail("Person not found"));
      const shareSplitIds = personSplitIds(person.id);
      const [balances, splitRows, settlements, linked, theirs] =
        await Promise.all([
          combinedBalances(user.id),
          db
            .select()
            .from(splitsTable)
            .where(
              and(
                eq(splitsTable.userId, user.id),
                or(
                  eq(splitsTable.paidByPersonId, person.id),
                  inArray(splitsTable.id, shareSplitIds),
                ),
              ),
            )
            .orderBy(desc(splitsTable.date), desc(splitsTable.id)),
          db
            .select()
            .from(settlementsTable)
            .where(
              and(
                eq(settlementsTable.userId, user.id),
                eq(settlementsTable.personId, person.id),
              ),
            )
            .orderBy(desc(settlementsTable.date), desc(settlementsTable.id)),
          person.linkedUserId
            ? db
                .select({ username: usersTable.username })
                .from(usersTable)
                .where(eq(usersTable.id, person.linkedUserId))
                .limit(1)
            : [],
          person.linkedUserId
            ? counterpartActivity(user.id, person.linkedUserId)
            : [],
        ]);
      const splits = await hydrateSplits(user.id, splitRows);
      const activity = [
        ...splits.map((s) => {
          const theirShare =
            s.shares.find((x) => x.personId === person.id)?.amount ?? 0;
          // Effect on this person's balance with the user (a bill a third
          // person paid doesn't move it, as in personBalances).
          const effect = !s.paidBy
            ? theirShare
            : s.paidBy.id === person.id
              ? -s.myShare
              : 0;
          return {
            kind: "split" as const,
            key: `s${s.id}`,
            date: s.date,
            effect,
            split: s,
          };
        }),
        ...settlements.map((st) => ({
          kind: "settlement" as const,
          key: `p${st.id}`,
          date: st.date,
          effect:
            st.direction === "received"
              ? -amountOf(st.amount)
              : amountOf(st.amount),
          settlement: {
            ...st,
            amount: amountOf(st.amount),
            recordedBy: "me" as "me" | "them",
          },
        })),
        // What they recorded about the user in their own books: it counts
        // in the balance above, so it's listed too (read-only here).
        ...theirs,
      ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      return ok({
        person: { ...person, username: linked[0]?.username ?? null },
        balance: balanceInRupees(balances.get(person.id)),
        activity,
      });
    },
    { params: tId },
  )
  .post(
    "/",
    async ({ user, body }) => {
      const [row] = await db
        .insert(peopleTable)
        .values({
          ...body,
          name: body.name.trim(),
          phone: body.phone?.trim() || null,
          email: body.email?.trim() || null,
          userId: user.id,
        })
        .returning();
      return ok(
        { ...row!, balance: balanceInRupees(undefined) },
        `${row!.name} added`,
      );
    },
    { body: personBody },
  )
  /** Tag a platform user by exact @username: creates (or returns) the person linked to them. */
  .post(
    "/link",
    async ({ user, body, status }) => {
      const found = await findTaggable(user.id, body.username);
      if (!found.ok) return status(found.code, fail(found.message));
      const { id: targetId, target } = found;
      const [created] = await db
        .insert(peopleTable)
        .values({
          userId: user.id,
          linkedUserId: targetId,
          name: target.name,
          relation: "friend",
        })
        .onConflictDoNothing()
        .returning({ id: peopleTable.id });
      if (created) void notifyTagged(user, targetId, 0);
      const [row] = await db
        .select()
        .from(peopleTable)
        .where(
          and(
            eq(peopleTable.userId, user.id),
            eq(peopleTable.linkedUserId, targetId),
          ),
        )
        .limit(1);
      return ok(
        {
          ...row!,
          username: target.username,
          balance: balanceInRupees(undefined),
        },
        `@${target.username} added`,
      );
    },
    { body: tUsername },
  )
  /**
   * Tag someone already in the user's people (added before they joined) by
   * their @username. Every split they're on so far is shared with them at
   * once, exactly as if they'd been tagged from the start.
   */
  .post(
    "/:id/link",
    async ({ user, params, body, status }) => {
      const [person] = await ownedPeople(user.id, [params.id]);
      if (!person) return status(404, fail("Person not found"));
      const found = await findTaggable(user.id, body.username);
      if (!found.ok) return status(found.code, fail(found.message));
      const { id: targetId, target } = found;
      if (person.linkedUserId === targetId)
        return ok(
          { ...person, username: target.username, shared: 0 },
          `${person.name} is already @${target.username}`,
        );
      if (person.linkedUserId)
        return status(
          409,
          fail(`${person.name} is already tagged. Untag them first.`),
        );
      const [other] = await db
        .select({ name: peopleTable.name })
        .from(peopleTable)
        .where(
          and(
            eq(peopleTable.userId, user.id),
            eq(peopleTable.linkedUserId, targetId),
          ),
        )
        .limit(1);
      if (other)
        return status(
          409,
          fail(
            `@${target.username} is already in your people as ${other.name}`,
          ),
        );
      let shared = 0;
      try {
        await db.transaction(async (tx) => {
          await tx
            .update(peopleTable)
            .set({ linkedUserId: targetId })
            .where(eq(peopleTable.id, person.id));
          const splits = await tx
            .select({
              id: splitsTable.id,
              userId: splitsTable.userId,
              description: splitsTable.description,
              date: splitsTable.date,
              categoryId: splitsTable.categoryId,
            })
            .from(splitsTable)
            .where(
              and(
                eq(splitsTable.userId, user.id),
                inArray(splitsTable.id, personSplitIds(person.id)),
              ),
            );
          for (const split of splits)
            await syncSharedTransactions(tx, split, targetId);
          shared = splits.length;
        });
      } catch (e) {
        if (isUniqueViolation(e))
          return status(
            409,
            fail(`@${target.username} is already in your people`),
          );
        throw e;
      }
      void notifyTagged(user, targetId, shared);
      return ok(
        {
          ...person,
          linkedUserId: targetId,
          username: target.username,
          shared,
        },
        shared
          ? `${person.name} tagged as @${target.username} · ${shared} past ${shared === 1 ? "split" : "splits"} shared`
          : `${person.name} tagged as @${target.username}`,
      );
    },
    { params: tId, body: tUsername },
  )
  /** Untag: they stop seeing this user's splits and lose their copies. */
  .delete(
    "/:id/link",
    async ({ user, params, status }) => {
      const [person] = await ownedPeople(user.id, [params.id]);
      if (!person) return status(404, fail("Person not found"));
      const linked = person.linkedUserId;
      if (!linked) return ok(person, `${person.name} isn't tagged`);
      const recurring = await sharesOfPerson(user.id, person.id);
      await db.transaction(async (tx) => {
        await tx
          .update(peopleTable)
          .set({ linkedUserId: null })
          .where(eq(peopleTable.id, person.id));
        await tx
          .delete(transactionsTable)
          .where(
            and(
              eq(transactionsTable.userId, linked),
              inArray(
                transactionsTable.sharedSplitId,
                personSplitIds(person.id),
              ),
            ),
          );
      });
      await endSharesOf(user, recurring);
      return ok({ ...person, linkedUserId: null }, `${person.name} untagged`);
    },
    { params: tId },
  )
  .patch(
    "/:id",
    async ({ user, params, body, status }) => {
      const [row] = await db
        .update(peopleTable)
        .set({
          ...body,
          ...(body.name && { name: body.name.trim() }),
          ...(body.phone !== undefined && {
            phone: body.phone?.trim() || null,
          }),
          ...(body.email !== undefined && {
            email: body.email?.trim() || null,
          }),
        })
        .where(
          and(eq(peopleTable.id, params.id), eq(peopleTable.userId, user.id)),
        )
        .returning();
      return row ? ok(row, "Saved") : status(404, fail("Person not found"));
    },
    { params: tId, body: t.Partial(personBody) },
  )
  .delete(
    "/:id",
    async ({ user, params, status }) => {
      try {
        const recurring = await sharesOfPerson(user.id, params.id);
        const [row] = await db
          .delete(peopleTable)
          .where(
            and(eq(peopleTable.id, params.id), eq(peopleTable.userId, user.id)),
          )
          .returning();
        if (row) await endSharesOf(user, recurring);
        return row
          ? ok(null, `${row.name} removed`)
          : status(404, fail("Person not found"));
      } catch (e) {
        if (isFkViolation(e))
          return status(
            409,
            fail(
              "This person has shared expenses or payments. Delete those first.",
            ),
          );
        throw e;
      }
    },
    { params: tId },
  );

/* ============================ groups ============================ */

const groupBody = t.Object({
  name: t.String({ minLength: 1, maxLength: 60 }),
  icon: t.String({ pattern: "^[a-z0-9-]{1,40}$" }),
  color: t.String({ pattern: "^#[0-9a-fA-F]{6}$" }),
  memberIds: t.Array(t.Integer({ minimum: 1 }), { maxItems: 100 }),
});

async function groupMembers(groupIds: number[]) {
  if (!groupIds.length) return [];
  return db
    .select({ groupId: splitGroupMembersTable.groupId, person: peopleTable })
    .from(splitGroupMembersTable)
    .innerJoin(peopleTable, eq(peopleTable.id, splitGroupMembersTable.personId))
    .where(inArray(splitGroupMembersTable.groupId, groupIds))
    .orderBy(peopleTable.name);
}

async function setMembers(
  userId: number,
  groupId: number,
  memberIds: number[],
) {
  const people = await ownedPeople(userId, [...new Set(memberIds)]);
  await db
    .delete(splitGroupMembersTable)
    .where(eq(splitGroupMembersTable.groupId, groupId));
  if (people.length)
    await db
      .insert(splitGroupMembersTable)
      .values(people.map((p) => ({ groupId, personId: p.id })));
}

const groupsController = new Elysia({
  name: "split_groups_controller",
  prefix: "/split-groups",
})
  .use(protectedUser)
  .get("/", async ({ user }) => {
    const groups = await db
      .select({
        group: splitGroupsTable,
        spent: sql<string>`coalesce((select sum(${splitsTable.total}) from ${splitsTable} where ${splitsTable.groupId} = "split_groups"."id"), 0)`,
      })
      .from(splitGroupsTable)
      .where(eq(splitGroupsTable.userId, user.id))
      .orderBy(desc(splitGroupsTable.createdAt));
    const members = await groupMembers(groups.map((g) => g.group.id));
    return ok(
      groups.map(({ group, spent }) => {
        return {
          ...group,
          totalSpent: amountOf(spent),
          members: members
            .filter((m) => m.groupId === group.id)
            .map((m) => m.person),
        };
      }),
    );
  })
  .get(
    "/:id",
    async ({ user, params, status }) => {
      const group = await ownedGroup(user.id, params.id);
      if (!group) return status(404, fail("Group not found"));
      const [members, balances, splitRows] = await Promise.all([
        groupMembers([group.id]),
        // Overall balance with each member (repayments are rarely tied to
        // one group), both sides' books: the same number the chats show.
        combinedBalances(user.id),
        db
          .select()
          .from(splitsTable)
          .where(
            and(
              eq(splitsTable.userId, user.id),
              eq(splitsTable.groupId, group.id),
            ),
          )
          .orderBy(desc(splitsTable.date), desc(splitsTable.id)),
      ]);
      const splits = await hydrateSplits(user.id, splitRows);
      return ok({
        group,
        totalSpent: splits.reduce((a, s) => a + s.total, 0),
        myTotalShare: splits.reduce((a, s) => a + s.myShare, 0),
        paidByMe: splits
          .filter((s) => !s.paidBy)
          .reduce((a, s) => a + s.total, 0),
        members: members.map((m) => ({
          ...m.person,
          balance: balanceInRupees(balances.get(m.person.id)),
        })),
        splits,
      });
    },
    { params: tId },
  )
  .post(
    "/",
    async ({ user, body }) => {
      const [group] = await db
        .insert(splitGroupsTable)
        .values({
          name: body.name.trim(),
          icon: body.icon,
          color: body.color,
          userId: user.id,
        })
        .returning();
      await setMembers(user.id, group!.id, body.memberIds);
      return ok(group!, "Group created");
    },
    { body: groupBody },
  )
  .patch(
    "/:id",
    async ({ user, params, body, status }) => {
      const group = await ownedGroup(user.id, params.id);
      if (!group) return status(404, fail("Group not found"));
      const { memberIds, ...rest } = body;
      if (Object.keys(rest).length)
        await db
          .update(splitGroupsTable)
          .set({ ...rest, ...(rest.name && { name: rest.name.trim() }) })
          .where(eq(splitGroupsTable.id, group.id));
      if (memberIds) await setMembers(user.id, group.id, memberIds);
      return ok(null, "Group updated");
    },
    { params: tId, body: t.Partial(groupBody) },
  )
  .delete(
    "/:id",
    async ({ user, params, status }) => {
      const [row] = await db
        .delete(splitGroupsTable)
        .where(
          and(
            eq(splitGroupsTable.id, params.id),
            eq(splitGroupsTable.userId, user.id),
          ),
        )
        .returning();
      return row
        ? ok(null, "Group deleted (its expenses and balances are kept)")
        : status(404, fail("Group not found"));
    },
    { params: tId },
  );

/* ============================ splits ============================ */

const splitBody = t.Object({
  description: t.String({ minLength: 1, maxLength: 120 }),
  total: t.Integer({ exclusiveMinimum: 0, maximum: 100_000_000_000 }),
  date: tDate,
  groupId: t.Optional(t.Nullable(t.Integer({ minimum: 1 }))),
  /** null / omitted = the user paid */
  paidByPersonId: t.Optional(t.Nullable(t.Integer({ minimum: 1 }))),
  method: tEnum(splitMethods),
  participants: t.Array(
    t.Object({
      personId: t.Nullable(t.Integer({ minimum: 1 })),
      value: t.Optional(t.Number({ minimum: 0 })),
    }),
    { minItems: 1, maxItems: 100 },
  ),
  categoryId: t.Optional(t.Nullable(t.Integer({ minimum: 1 }))),
  /** `skipped` = don't book the user's own share as an expense. */
  ownShare: t.Optional(tEnum(ownShareModes)),
  /** Account your share is recorded against (null = default account). */
  accountId: t.Optional(t.Nullable(t.Integer({ minimum: 1 }))),
  eventId: t.Optional(t.Nullable(t.Integer({ minimum: 1 }))),
  /** Book your share is recorded in (null = default book). */
  bookId: t.Optional(t.Nullable(t.Integer({ minimum: 1 }))),
  note: t.Optional(t.Nullable(t.String({ maxLength: 500 }))),
  /** Turn an existing plain transaction into this split (it's replaced by the user's share). */
  fromTransactionId: t.Optional(t.Integer({ minimum: 1 })),
});
type SplitBody = typeof splitBody.static;

/** Validates ownership + share maths. Returns the rows to write or an error message. */
async function prepareSplit(userId: number, body: SplitBody) {
  const personIds = [
    ...body.participants
      .map((p) => p.personId)
      .filter((x): x is number => x !== null),
    ...(body.paidByPersonId ? [body.paidByPersonId] : []),
  ];
  const unique = [...new Set(personIds)];
  const owned = await ownedPeople(userId, unique);
  if (owned.length !== unique.length)
    return { error: "Unknown person in this split" };
  const linked = owned.flatMap((p) => (p.linkedUserId ? [p.linkedUserId] : []));
  if ((await usersBlocking(userId, linked)).length)
    return { error: "Someone in this split has blocked you from tagging them" };
  if (body.groupId && !(await ownedGroup(userId, body.groupId)))
    return { error: "Group not found" };
  if (body.categoryId && !(await ownedDebitCategory(userId, body.categoryId)))
    return { error: "Pick an expense category" };
  if (body.accountId) {
    const account = await accountService.resolve(userId, body.accountId);
    if (!account.ok) return { error: account.message };
  }
  if (body.bookId) {
    const book = await bookService.resolve(userId, body.bookId);
    if (!book.ok) return { error: book.message };
  }
  const event = await eventService.resolve(userId, body.eventId);
  if (!event.ok) return { error: event.message };

  const meIn = body.participants.some((p) => p.personId === null);
  if (body.paidByPersonId && !meIn)
    return {
      error: "You're not part of this expense, so there's nothing to track",
    };
  if (
    !body.paidByPersonId &&
    !body.participants.some((p) => p.personId !== null)
  )
    return { error: "Add at least one person to split with" };

  const total = body.total;
  const result = computeShares(total, body.method, body.participants);
  if (!result.ok) return { error: result.message };
  const myShare = result.shares.find((s) => s.personId === null)?.amount ?? 0;
  return { total, shares: result.shares, myShare };
}

/** The saved split for a create the client already sent once, if any. */
async function splitByClientId(userId: number, clientId: string | undefined) {
  if (!clientId) return null;
  const [row] = await db
    .select()
    .from(splitsTable)
    .where(
      and(eq(splitsTable.userId, userId), eq(splitsTable.clientId, clientId)),
    )
    .limit(1);
  if (!row) return null;
  const [split] = await hydrateSplits(userId, [row]);
  return split ?? null;
}

async function getSplit(userId: number, id: number) {
  const [row] = await db
    .select()
    .from(splitsTable)
    .where(and(eq(splitsTable.id, id), eq(splitsTable.userId, userId)))
    .limit(1);
  if (!row) return null;
  const [split] = await hydrateSplits(userId, [row]);
  return split ?? null;
}

const splitsController = new Elysia({
  name: "splits_controller",
  prefix: "/splits",
})
  .use(protectedUser)
  .get(
    "/",
    async ({ user, query }) => {
      const rows = await db
        .select()
        .from(splitsTable)
        .where(
          and(
            eq(splitsTable.userId, user.id),
            query.groupId ? eq(splitsTable.groupId, query.groupId) : undefined,
          ),
        )
        .orderBy(desc(splitsTable.date), desc(splitsTable.id))
        .limit(query.limit ?? 50);
      return ok(await hydrateSplits(user.id, rows));
    },
    {
      query: t.Object({
        groupId: t.Optional(t.Numeric()),
        limit: t.Optional(t.Numeric({ minimum: 1, maximum: 200 })),
      }),
    },
  )
  /** Splits other users tagged me on (read-only), with whether my copy is
   * booked, where it is filed and the category it would go to. */
  .get("/shared", async ({ user }) => {
    const source = alias(categoriesTable, "source_category");
    const mine = alias(categoriesTable, "copy_category");
    const rows = await db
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
        copyId: transactionsTable.id,
        picked: sharedSplitPrefsTable.categoryId,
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
        transactionsTable,
        and(
          eq(transactionsTable.sharedSplitId, splitsTable.id),
          eq(transactionsTable.userId, user.id),
        ),
      )
      .leftJoin(mine, eq(mine.id, transactionsTable.categoryId))
      .leftJoin(
        splitDisputesTable,
        and(
          eq(splitDisputesTable.splitId, splitsTable.id),
          eq(splitDisputesTable.userId, user.id),
        ),
      )
      .leftJoin(
        sharedSplitPrefsTable,
        and(
          eq(sharedSplitPrefsTable.splitId, splitsTable.id),
          eq(sharedSplitPrefsTable.userId, user.id),
        ),
      )
      .where(eq(peopleTable.linkedUserId, user.id))
      .orderBy(desc(splitsTable.date), desc(splitsTable.id));

    // One lookup per owner category, however many splits use it.
    const matches = new Map<
      number,
      Awaited<ReturnType<typeof matchSharedCategory>>
    >();
    for (const r of rows) {
      const id = r.sourceCategory?.id;
      if (id && !matches.has(id))
        matches.set(id, await matchSharedCategory(db, user.id, id));
    }
    return ok(
      rows.map(({ copyId, total, myShare, picked, ...r }) => {
        const found = r.sourceCategory
          ? matches.get(r.sourceCategory.id)
          : null;
        const match: SharedCategoryMatch = picked
          ? "picked"
          : (found?.match ?? "unmatched");
        return {
          ...r,
          total: amountOf(total),
          myShare: amountOf(myShare),
          /** Whether my share is booked as an expense in my own books. */
          decision: copyId !== null ? ("added" as const) : ("skipped" as const),
          /** My category for it: my pick, a remembered rule, the same name
           * as theirs, or `unmatched` (ask me). */
          categoryMatch: match,
          suggestedCategoryId: picked ?? found?.categoryId ?? null,
        };
      }),
    );
  })
  .put(
    "/shared/:id/decision",
    async ({ user, params, body, status }) => {
      const [split] = await db
        .select({
          id: splitsTable.id,
          userId: splitsTable.userId,
          description: splitsTable.description,
          date: splitsTable.date,
          categoryId: splitsTable.categoryId,
        })
        .from(splitsTable)
        .innerJoin(
          splitSharesTable,
          eq(splitSharesTable.splitId, splitsTable.id),
        )
        .innerJoin(peopleTable, eq(peopleTable.id, splitSharesTable.personId))
        .where(
          and(
            eq(splitsTable.id, params.id),
            eq(peopleTable.linkedUserId, user.id),
          ),
        )
        .limit(1);
      if (!split) return status(404, fail("Split not found"));
      const category = body.categoryId
        ? await ownedDebitCategory(user.id, body.categoryId)
        : undefined;
      if (body.categoryId && !category)
        return status(400, fail("Pick one of your expense categories"));
      const always = body.remember === "always" && !!category;
      if (always && !split.categoryId)
        return status(
          400,
          fail("This split has no category of theirs to remember"),
        );
      let moved = 0;
      await db.transaction(async (tx) => {
        await tx
          .insert(sharedSplitPrefsTable)
          .values({
            splitId: split.id,
            userId: user.id,
            decision: body.decision,
            categoryId: category?.id ?? null,
          })
          .onConflictDoUpdate({
            target: [
              sharedSplitPrefsTable.splitId,
              sharedSplitPrefsTable.userId,
            ],
            set: {
              decision: body.decision,
              decidedAt: new Date(),
              ...(category && { categoryId: category.id }),
            },
          });
        await syncSharedTransactions(tx, split, user.id, category?.id);
        if (always && category && split.categoryId) {
          await rememberSharedCategory(
            tx,
            user.id,
            split.categoryId,
            category.id,
          );
          moved = await refileFallbackCopies(
            tx,
            user.id,
            split.categoryId,
            category.id,
          );
        }
      });
      const where = category ? ` under ${category.name}` : "";
      return ok(
        { decision: body.decision },
        body.decision === "added"
          ? `Added to your expenses${where}${
              moved ? ` (and moved ${moved} more like it)` : ""
            }`
          : "Removed from your expenses",
      );
    },
    {
      params: tId,
      body: t.Object({
        decision: tEnum(sharedSplitDecisions),
        /** My expense category for the copy; omitted = keep / match. */
        categoryId: t.Optional(t.Integer({ minimum: 1 })),
        /** `always` also files their future splits in that category here. */
        remember: t.Optional(tEnum(["split", "always"] as const)),
      }),
    },
  )
  .get("/summary", async ({ user }) => {
    const balances = await combinedBalances(user.id);
    let owedToYou = 0;
    let youOwe = 0;
    for (const b of balances.values()) {
      if (b.net > 0) owedToYou += b.net;
      else youOwe -= b.net;
    }
    return ok({
      owedToYou: amountOf(owedToYou),
      youOwe: amountOf(youOwe),
      net: amountOf(owedToYou - youOwe),
    });
  })
  .get(
    "/:id",
    async ({ user, params, status }) => {
      const split = await getSplit(user.id, params.id);
      return split ? ok(split) : status(404, fail("Split not found"));
    },
    { params: tId },
  )
  .post(
    "/",
    async ({ user, body, status }) => {
      const again = await splitByClientId(user.id, body.clientId);
      if (again) return ok(again, "Expense split");
      const prep = await prepareSplit(user.id, body);
      if ("error" in prep) return status(400, fail(prep.error!));

      let accountId = body.accountId ?? null;
      let eventId = body.eventId ?? null;
      let bookId = body.bookId ?? null;
      if (body.fromTransactionId) {
        const [src] = await db
          .select()
          .from(transactionsTable)
          .where(
            and(
              eq(transactionsTable.id, body.fromTransactionId),
              eq(transactionsTable.userId, user.id),
            ),
          )
          .limit(1);
        if (src?.type !== "debit" || src.splitId)
          return status(400, fail("That transaction can't be split"));
        // Keep the original transaction's account, event and book unless changed.
        if (body.accountId === undefined) accountId = src.accountId;
        if (body.eventId === undefined) eventId = src.eventId;
        if (body.bookId === undefined) bookId = src.bookId;
      }

      const id = await db
        .transaction(async (tx) => {
          const [split] = await tx
            .insert(splitsTable)
            .values({
              userId: user.id,
              groupId: body.groupId ?? null,
              description: body.description.trim(),
              total: prep.total,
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
            .insert(splitSharesTable)
            .values(prep.shares.map((s) => ({ ...s, splitId: split!.id })));
          // Bills attached to the original transaction move to the split's
          // "your share" row (when there is one) instead of being lost.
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
            await tx
              .delete(transactionsTable)
              .where(eq(transactionsTable.id, body.fromTransactionId));
          await syncShareTransaction(tx, split!, prep.myShare);
          if (carried.length) {
            const [share] = await tx
              .select({ id: transactionsTable.id })
              .from(transactionsTable)
              .where(
                and(
                  eq(transactionsTable.splitId, split!.id),
                  eq(transactionsTable.userId, user.id),
                ),
              )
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
          await syncSharedTransactions(tx, split!);
          return split!.id;
        })
        .catch(async (e) => {
          // The same create raced in twice: answer with the one that won.
          const won = isUniqueViolation(e)
            ? await splitByClientId(user.id, body.clientId)
            : null;
          if (won) return won.id;
          throw e;
        });
      void splitSnapshot(user.id, id).then((after) =>
        notifySplitChange(user, null, after),
      );
      const made = await getSplit(user.id, id);
      if (made)
        void postSplitCard(user.id, id, "created", {
          description: made.description,
          total: made.total,
        }).catch((e) => console.error("[Chat] split card", e));
      return ok(made, "Expense split");
    },
    { body: t.Composite([splitBody, t.Object({ clientId: tClientId })]) },
  )
  .put(
    "/:id",
    async ({ user, params, body, status }) => {
      const existing = await getSplit(user.id, params.id);
      if (!existing) return status(404, fail("Split not found"));
      const verdict = editVerdict(existing.updatedAt, body);
      if (verdict === "stale") return status(409, staleEdit(existing));
      const prep = await prepareSplit(user.id, body);
      if ("error" in prep) return status(400, fail(prep.error!));
      const before = await splitSnapshot(user.id, params.id);
      await db.transaction(async (tx) => {
        const [split] = await tx
          .update(splitsTable)
          .set({
            groupId: body.groupId ?? null,
            description: body.description.trim(),
            total: prep.total,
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
          .where(eq(splitsTable.id, params.id))
          .returning();
        await tx
          .delete(splitSharesTable)
          .where(eq(splitSharesTable.splitId, params.id));
        await tx
          .insert(splitSharesTable)
          .values(prep.shares.map((s) => ({ ...s, splitId: params.id })));
        await syncShareTransaction(tx, split!, prep.myShare);
        await syncSharedTransactions(tx, split!);
      });
      void splitSnapshot(user.id, params.id).then((after) =>
        notifySplitChange(user, before, after),
      );
      const saved = (await getSplit(user.id, params.id))!;
      void postSplitCard(user.id, params.id, "updated", {
        description: saved.description,
        total: saved.total,
      }).catch((e) => console.error("[Chat] split card", e));
      return ok(
        {
          ...saved,
          /** What this edit replaced when it won over a change made elsewhere. */
          replaced: verdict === "overwrite" ? existing : null,
        },
        verdict === "overwrite"
          ? "Split updated, replacing a change from another device"
          : "Split updated",
      );
    },
    {
      params: tId,
      body: t.Composite([
        t.Omit(splitBody, ["fromTransactionId"]),
        t.Object(tSyncMeta),
      ]),
    },
  )
  .delete(
    "/:id",
    async ({ user, params, status }) => {
      const before = await splitSnapshot(user.id, params.id);
      // Where its card goes, worked out while the split still exists.
      const rooms = before ? await splitRooms(user.id, params.id) : [];
      // Cascades to shares and to the user's share transaction.
      const [row] = await db
        .delete(splitsTable)
        .where(
          and(eq(splitsTable.id, params.id), eq(splitsTable.userId, user.id)),
        )
        .returning();
      if (row) {
        void notifySplitChange(user, before, null);
        void postSplitCard(
          user.id,
          params.id,
          "deleted",
          { description: row.description, total: row.total },
          rooms,
        ).catch((e) => console.error("[Chat] split card", e));
      }
      return row
        ? ok(null, "Split deleted")
        : status(404, fail("Split not found"));
    },
    { params: tId },
  );

/* ============================ settlements ============================ */

const settlementsController = new Elysia({
  name: "settlements_controller",
  prefix: "/settlements",
})
  .use(protectedUser)
  .post(
    "/",
    async ({ user, body, status }) => {
      const [person] = await ownedPeople(user.id, [body.personId]);
      if (!person) return status(404, fail("Person not found"));
      // The group a payment was recorded from, so its card lands in that
      // group's chat: the owner's group, or (for a member paying the owner
      // back from the group chat) a group both of them are in.
      if (
        body.groupId &&
        !(await ownedGroup(user.id, body.groupId)) &&
        !(await sharesGroup(user.id, person.linkedUserId, body.groupId))
      )
        return status(404, fail("Group not found"));
      // A retried offline create with the same clientId is a no-op.
      const [row] = await db
        .insert(settlementsTable)
        .values({
          userId: user.id,
          personId: person.id,
          groupId: body.groupId ?? null,
          direction: body.direction,
          amount: body.amount,
          date: body.date ?? today(),
          note: body.note?.trim() || null,
          clientId: body.clientId ?? null,
        })
        .onConflictDoNothing()
        .returning({ id: settlementsTable.id });
      const id =
        row?.id ??
        (
          await db
            .select({ id: settlementsTable.id })
            .from(settlementsTable)
            .where(
              and(
                eq(settlementsTable.userId, user.id),
                eq(settlementsTable.clientId, body.clientId!),
              ),
            )
            .limit(1)
        )[0]?.id;
      // A retry (no new row) already has its card.
      if (row)
        void postSettlementCard(row.id).catch((e) =>
          console.error("[Chat] payment card", e),
        );
      return ok(
        { id: id ?? null },
        body.direction === "received"
          ? `Recorded ${formatAmount(body.amount)} from ${person.name}`
          : `Recorded ${formatAmount(body.amount)} paid to ${person.name}`,
      );
    },
    {
      body: t.Object({
        personId: t.Integer({ minimum: 1 }),
        groupId: t.Optional(t.Nullable(t.Integer({ minimum: 1 }))),
        direction: tEnum(settlementDirections),
        amount: t.Integer({ exclusiveMinimum: 0, maximum: 100_000_000_000 }),
        date: t.Optional(tDate),
        note: t.Optional(t.Nullable(t.String({ maxLength: 200 }))),
        clientId: tClientId,
      }),
    },
  )
  .delete(
    "/:id",
    async ({ user, params, status }) => {
      // Its chat cards say it was removed (they lose the link on delete).
      await markSettlementCardsRemoved(user.id, params.id);
      const [row] = await db
        .delete(settlementsTable)
        .where(
          and(
            eq(settlementsTable.id, params.id),
            eq(settlementsTable.userId, user.id),
          ),
        )
        .returning();
      return row
        ? ok(null, "Payment removed")
        : status(404, fail("Payment not found"));
    },
    { params: tId },
  );

export const splitControllers = new Elysia({ name: "split_controllers" })
  .use(peopleController)
  .use(groupsController)
  .use(splitsController)
  .use(settlementsController);
