import { db } from "$/db";
import {
  attachmentsTable,
  splitSharesTable as SS,
  splitsTable as S,
  transactionsTable as T,
} from "$/db/schema";
import { AppError, isUniqueViolation } from "$/lib/errors";
import { editVerdict, staleEdit } from "$/lib/utils/sync";
import type {
  CreateSplit,
  UpdateSplit,
} from "$/lib/validations/split-validations";
import { and, eq, inArray } from "drizzle-orm";

import { billSnapshot, postSplitCard, postSplitEdit } from "./chat/cards";
import { splitRooms } from "./chat/open";
import { notifySplitChange, splitSnapshot } from "./split-notify-service";
import { prepareSplit, syncOwnShare } from "./split-prepare";
import { sourceTxnQuery } from "./split-queries";
import { splitTaggingService } from "./split-tagging-service";
import {
  getSplit,
  mustGetSplit,
  NOT_FOUND,
  splitByClientId,
} from "./split-view";

class SplitService {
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

  async create(
    user: { id: number; name: string },
    body: CreateSplit,
    agentId?: number,
  ) {
    const again = await splitByClientId(user.id, body.clientId);
    if (again) return again;
    const prep = await prepareSplit(user.id, body);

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
        await syncOwnShare(tx, split!, prep.myShare);
        if (agentId)
          await tx
            .update(T)
            .set({ agentId })
            .where(and(eq(T.splitId, split!.id), eq(T.userId, user.id)));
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
          ? await splitByClientId(user.id, body.clientId)
          : null;
        if (won) return won.id;
        throw e;
      });
    this.announce(user, id, null);
    const made = await getSplit(user.id, id);
    if (made) this.card(user.id, id, made);
    return made;
  }

  async update(
    user: { id: number; name: string },
    id: number,
    body: UpdateSplit,
  ) {
    const existing = await mustGetSplit(user.id, id);
    const verdict = editVerdict(existing.updatedAt, body);
    if (verdict === "stale") {
      const { message, data } = staleEdit(existing);
      throw new AppError(409, message, data);
    }
    const prep = await prepareSplit(user.id, body);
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
      await syncOwnShare(tx, split!, prep.myShare);
      await splitTaggingService.applyModes(tx, split!, terms);
      await splitTaggingService.syncCopies(tx, split!);
    });
    this.announce(user, id, before);
    const saved = (await getSplit(user.id, id))!;
    void postSplitEdit(user.id, id, { bill, rooms, at }).catch((e) =>
      console.error("[Chat] split card", e),
    );
    const overwrite = verdict === "overwrite";
    return {
      split: {
        ...saved,
        replaced: overwrite ? existing : null,
      },
      message: overwrite
        ? "Split updated, replacing a change from another device"
        : "Split updated",
    };
  }

  async remove(user: { id: number; name: string }, id: number) {
    const before = await splitSnapshot(user.id, id);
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
