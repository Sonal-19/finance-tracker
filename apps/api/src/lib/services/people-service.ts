import { db } from "$/db";
import { clientColumns, omitOwner } from "$/db/prepared";
import { peopleTable as P, splitsTable, transactionsTable } from "$/db/schema";
import { AppError, isFkViolation, isUniqueViolation } from "$/lib/errors";
import { amountOf } from "$/lib/utils/money";
import type {
  CreatePerson,
  TagUsername,
  UpdatePerson,
} from "$/lib/validations/people-validations";
import { and, eq, inArray } from "drizzle-orm";

import { type AttachmentInfo, attachmentService } from "./attachment-service";
import { avatarService } from "./avatar-service";
import {
  byLinkedUserQuery,
  listQuery,
  ownedQuery,
  pendingClaimsQuery,
  personSplitsQuery,
  settlementsQuery,
  splitIdsOf,
  theirSettlementsQuery,
  theirSharesQuery,
  theirSplitsQuery,
  themQuery,
  toConfirmQuery,
  usernameQuery,
} from "./people-queries";
import { rateLimitService } from "./rate-limit-service";
import { recurringShareService } from "./recurring-share-service";
import { splitBalanceService } from "./split-balance-service";
import { notifyTagged } from "./split-notify-service";
import { splitTaggingService } from "./split-tagging-service";
import { hydrateSplits } from "./split-view";
import { normalizeUsername, usernameService } from "./username-service";

const NOT_FOUND = "Person not found";

type Owner = { id: number; name: string; username?: string | null };

class PeopleService {
  owned(userId: number, ids: number[]) {
    if (!ids.length) return Promise.resolve([]);
    return ownedQuery.execute({ userId, ids });
  }

  private async mustOwn(userId: number, id: number) {
    const [person] = await this.owned(userId, [id]);
    if (!person) throw new AppError(404, NOT_FOUND);
    return person;
  }

  async list(userId: number) {
    const [rows, balances, claims, toConfirm] = await Promise.all([
      listQuery.execute({ userId }),
      splitBalanceService.combined(userId),
      pendingClaimsQuery.execute({ userId }),
      toConfirmQuery.execute({ userId }),
    ]);
    const faces = await avatarService.faces(
      rows.map((r) => r.person.linkedUserId),
    );
    return rows.map(({ person, username }) => ({
      ...person,
      username,
      avatar: person.linkedUserId
        ? (faces.get(person.linkedUserId) ?? null)
        : null,
      balance: splitBalanceService.toRupees(balances.get(person.id)),
      pendingClaims:
        (claims.find((c) => c.personId === person.id)?.count ?? 0) +
        (toConfirm.find((c) => c.byUserId === person.linkedUserId)?.count ?? 0),
    }));
  }

  async detail(userId: number, id: number) {
    const person = await this.mustOwn(userId, id);
    const [balances, splitRows, settlements, linked, theirs] =
      await Promise.all([
        splitBalanceService.combined(userId),
        personSplitsQuery.execute({ userId, personId: person.id }),
        settlementsQuery.execute({ userId, personId: person.id }),
        person.linkedUserId
          ? usernameQuery.execute({ id: person.linkedUserId })
          : undefined,
        person.linkedUserId
          ? this.counterpartActivity(userId, person.linkedUserId)
          : [],
      ]);
    const [splits, files] = await Promise.all([
      hydrateSplits(userId, splitRows),
      attachmentService.bySettlement(settlements.map((st) => st.id)),
    ]);
    const activity = [
      ...splits.map((s) => {
        const theirShare =
          s.shares.find((x) => x.personId === person.id)?.amount ?? 0;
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
          st.status !== "confirmed"
            ? 0
            : st.direction === "received"
              ? -amountOf(st.amount)
              : amountOf(st.amount),
        settlement: {
          ...st,
          amount: amountOf(st.amount),
          recordedBy: "me" as "me" | "them",
          attachments: files.get(st.id) ?? [],
        },
      })),
      ...theirs,
    ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    return {
      person: {
        ...omitOwner(person),
        username: linked?.username ?? null,
      },
      balance: splitBalanceService.toRupees(balances.get(person.id)),
      activity,
    };
  }

  private async counterpartActivity(userId: number, otherId: number) {
    const [them] = await themQuery.execute({ userId, otherId });
    if (!them) return [];
    const args = { userId, otherId, personId: them.id };
    const [splits, shares, settlements] = await Promise.all([
      theirSplitsQuery.execute(args),
      theirSharesQuery.execute(args),
      theirSettlementsQuery.execute(args),
    ]);
    const shareOf = (splitId: number, personId: number | null) =>
      shares.find((x) => x.splitId === splitId && x.personId === personId)
        ?.amount ?? 0;
    return [
      ...splits.map(({ split: sp, group, payerName, choice, dispute }) => {
        const myShare = shareOf(sp.id, them.id);
        const theirShare = shareOf(sp.id, null);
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
            agreement:
              choice === "awaiting"
                ? ("awaiting" as const)
                : ("counted" as const),
            dispute,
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
        effect:
          st.status !== "confirmed"
            ? 0
            : st.direction === "received"
              ? amountOf(st.amount)
              : -amountOf(st.amount),
        settlement: {
          ...st,
          direction: (st.direction === "received" ? "paid" : "received") as
            "paid" | "received",
          amount: amountOf(st.amount),
          recordedBy: "them" as "me" | "them",
          attachments: [] as AttachmentInfo[],
        },
      })),
    ];
  }

  async create(userId: number, body: CreatePerson) {
    const [row] = await db
      .insert(P)
      .values({
        ...body,
        name: body.name.trim(),
        phone: body.phone?.trim() || null,
        email: body.email?.trim() || null,
        userId,
      })
      .returning(clientColumns(P));
    return { ...row!, balance: splitBalanceService.toRupees(undefined) };
  }

  async update(userId: number, id: number, body: UpdatePerson) {
    if (body.splitMode && !(await this.mustOwn(userId, id)).linkedUserId)
      throw new AppError(
        400,
        "Tag them first: only people on the app add bills",
      );
    const [row] = await db
      .update(P)
      .set({
        ...body,
        ...(body.name && { name: body.name.trim() }),
        ...(body.phone !== undefined && { phone: body.phone?.trim() || null }),
        ...(body.email !== undefined && { email: body.email?.trim() || null }),
      })
      .where(and(eq(P.id, id), eq(P.userId, userId)))
      .returning(clientColumns(P));
    if (!row) throw new AppError(404, NOT_FOUND);
    return row;
  }

  async remove(owner: Owner, id: number) {
    try {
      const recurring = await recurringShareService.ofPerson(owner.id, id);
      const [row] = await db
        .delete(P)
        .where(and(eq(P.id, id), eq(P.userId, owner.id)))
        .returning();
      if (!row) throw new AppError(404, NOT_FOUND);
      await recurringShareService.endOfPerson(owner, recurring);
      return row;
    } catch (e) {
      if (isFkViolation(e))
        throw new AppError(
          409,
          "This person has shared expenses or payments. Delete those first.",
        );
      throw e;
    }
  }

  private async findTaggable(userId: number, username: string) {
    if (!rateLimitService.hit(`tag:${userId}`, 30, 60_000))
      throw new AppError(429, "Too many lookups. Try again shortly.");
    const notFound = new AppError(404, "No user found with that username");
    const id = usernameService.findUserId(
      normalizeUsername(username.trim().replace(/^@/, "")),
    );
    if (id === null) throw notFound;
    if (id === userId) throw new AppError(400, "You can't tag yourself");
    if ((await splitTaggingService.blockedBy(userId, [id])).length)
      throw notFound;
    const target = await usernameQuery.execute({ id });
    if (!target) throw notFound;
    return { id, target };
  }

  async link(owner: Owner, { username, splitMode }: TagUsername) {
    const { id: targetId, target } = await this.findTaggable(
      owner.id,
      username,
    );
    const [created] = await db
      .insert(P)
      .values({
        userId: owner.id,
        linkedUserId: targetId,
        name: target.name,
        relation: "friend",
        splitMode,
      })
      .onConflictDoNothing()
      .returning({ id: P.id });
    if (!created && splitMode)
      await db
        .update(P)
        .set({ splitMode })
        .where(and(eq(P.userId, owner.id), eq(P.linkedUserId, targetId)));
    if (created) void notifyTagged(owner, targetId, 0);
    const row = await byLinkedUserQuery.execute({
      userId: owner.id,
      linkedUserId: targetId,
    });
    return {
      person: {
        ...row!,
        username: target.username,
        balance: splitBalanceService.toRupees(undefined),
      },
      message: `@${target.username} added`,
    };
  }

  async linkExisting(
    owner: Owner,
    id: number,
    { username, splitMode }: TagUsername,
  ) {
    const person = await this.mustOwn(owner.id, id);
    const { id: targetId, target } = await this.findTaggable(
      owner.id,
      username,
    );
    if (person.linkedUserId === targetId)
      return {
        person: { ...person, username: target.username, shared: 0 },
        message: `${person.name} is already @${target.username}`,
      };
    if (person.linkedUserId)
      throw new AppError(
        409,
        `${person.name} is already tagged. Untag them first.`,
      );
    const other = await byLinkedUserQuery.execute({
      userId: owner.id,
      linkedUserId: targetId,
    });
    if (other)
      throw new AppError(
        409,
        `@${target.username} is already in your people as ${other.name}`,
      );
    let shared = 0;
    try {
      await db.transaction(async (tx) => {
        await tx
          .update(P)
          .set({ linkedUserId: targetId, splitMode })
          .where(eq(P.id, person.id));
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
              eq(splitsTable.userId, owner.id),
              inArray(splitsTable.id, splitIdsOf(person.id)),
            ),
          );
        for (const split of splits) {
          const known = await splitTaggingService.termsOf(tx, split.id);
          known.delete(targetId);
          await splitTaggingService.applyModes(tx, split, known);
          await splitTaggingService.syncCopies(tx, split, targetId);
        }
        shared = splits.length;
      });
    } catch (e) {
      if (isUniqueViolation(e))
        throw new AppError(
          409,
          `@${target.username} is already in your people`,
        );
      throw e;
    }
    void notifyTagged(owner, targetId, shared);
    return {
      person: {
        ...person,
        linkedUserId: targetId,
        splitMode: splitMode ?? person.splitMode,
        username: target.username,
        shared,
      },
      message: shared
        ? `${person.name} tagged as @${target.username} · ${shared} past ${shared === 1 ? "split" : "splits"} shared`
        : `${person.name} tagged as @${target.username}`,
    };
  }

  async unlink(owner: Owner, id: number) {
    const person = await this.mustOwn(owner.id, id);
    const linked = person.linkedUserId;
    if (!linked) return { person, message: `${person.name} isn't tagged` };
    const recurring = await recurringShareService.ofPerson(owner.id, person.id);
    await db.transaction(async (tx) => {
      await tx
        .update(P)
        .set({ linkedUserId: null, splitMode: null })
        .where(eq(P.id, person.id));
      await tx
        .delete(transactionsTable)
        .where(
          and(
            eq(transactionsTable.userId, linked),
            inArray(transactionsTable.sharedSplitId, splitIdsOf(person.id)),
          ),
        );
    });
    await recurringShareService.endOfPerson(owner, recurring);
    return {
      person: { ...person, linkedUserId: null, splitMode: null },
      message: `${person.name} untagged`,
    };
  }
}

export const peopleService = new PeopleService();
