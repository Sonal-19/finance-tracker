import { db } from "$/db";
import { attachmentsTable as A, type SelectAttachment } from "$/db/schema";
import { AppError } from "$/lib/errors";
import type {
  ListAttachmentsQuery,
  UploadAttachment,
} from "$/lib/validations/attachment-validations";
import { and, eq } from "drizzle-orm";

import {
  cleanFileName,
  isImageType,
  newAttachmentKey,
  readUpload,
} from "./attachment-files";
import {
  byMessagesQuery,
  bySettlementsQuery,
  byTransactionsQuery,
  chatFileQuery,
  countQuery,
  deleteRowsQuery,
  keysQuery,
  listQuery,
  ofMessageQuery,
  orphansQuery,
  ownedKeyQuery,
  ownedQuery,
  ownedRecurringQuery,
  ownedSettlementQuery,
  ownedSplitQuery,
  ownedTransactionQuery,
  recurringCountQuery,
  recurringListQuery,
  settlementCountQuery,
  splitCountQuery,
  splitListQuery,
  usedQuery,
} from "./attachment-queries";
import { roomQuery } from "./chat/queries";
import { roomMembers } from "./chat/rooms";
import { storageService } from "./storage-service";

const MAX_ATTACHMENTS_PER_TRANSACTION = 5;

const MAX_ATTACHMENTS_PER_SETTLEMENT = 1;

const USER_STORAGE_QUOTA_BYTES = 500 * 1024 * 1024;

const serialize = (a: SelectAttachment) => ({
  id: a.id,
  fileName: a.fileName,
  contentType: a.contentType,
  size: a.size,
  createdAt: a.createdAt,
  v: Bun.hash(a.key).toString(36).slice(0, 8),
});

export type AttachmentInfo = ReturnType<typeof serialize>;

const STORAGE_FULL = "Your storage is full. Remove some older files first.";

async function removeRows(rows: { id: number; key: string }[]) {
  const gone: number[] = [];
  for (const r of rows) {
    try {
      await storageService.delete(r.key);
      gone.push(r.id);
    } catch (error) {
      console.error(`attachment ${r.id}: storage delete failed`, error);
    }
  }
  if (gone.length) await deleteRowsQuery.execute({ ids: gone });
  return gone.length;
}

class AttachmentService {
  #sweepTimer: ReturnType<typeof setInterval> | undefined;

  async list(userId: number, q: ListAttachmentsQuery) {
    const owners = [q.transactionId, q.splitId, q.recurringId].filter(Boolean);
    if (owners.length !== 1)
      throw new AppError(400, "Ask for one transaction, bill or rule's files");
    const rows = q.splitId
      ? await splitListQuery.execute({ userId, splitId: q.splitId })
      : q.recurringId
        ? await recurringListQuery.execute({
            userId,
            recurringId: q.recurringId,
          })
        : await listQuery.execute({ userId, transactionId: q.transactionId });
    return rows.map(serialize);
  }

  async #target(userId: number, body: UploadAttachment) {
    const owners = [
      body.transactionId,
      body.settlementId,
      body.splitId,
      body.recurringId,
    ].filter(Boolean);
    if (owners.length !== 1)
      throw new AppError(400, "Attach the file to a transaction or a payment");
    if (body.splitId) {
      const row = await ownedSplitQuery.execute({ id: body.splitId, userId });
      if (!row) throw new AppError(404, "Bill not found");
      return {
        columns: { splitId: row.id },
        folder: `b${row.id}`,
        count: () => splitCountQuery.execute({ splitId: row.id }),
        max: MAX_ATTACHMENTS_PER_TRANSACTION,
        tooMany: `A bill can have up to ${MAX_ATTACHMENTS_PER_TRANSACTION} files`,
      };
    }
    if (body.recurringId) {
      const row = await ownedRecurringQuery.execute({
        id: body.recurringId,
        userId,
      });
      if (!row) throw new AppError(404, "Recurring rule not found");
      return {
        columns: { recurringId: row.id },
        folder: `r${row.id}`,
        count: () => recurringCountQuery.execute({ recurringId: row.id }),
        max: MAX_ATTACHMENTS_PER_TRANSACTION,
        tooMany: `A recurring rule can have up to ${MAX_ATTACHMENTS_PER_TRANSACTION} files`,
      };
    }
    if (body.settlementId) {
      const row = await ownedSettlementQuery.execute({
        id: body.settlementId,
        userId,
      });
      if (!row) throw new AppError(404, "Payment not found");
      return {
        columns: { settlementId: row.id },
        folder: `s${row.id}`,
        count: () => settlementCountQuery.execute({ settlementId: row.id }),
        max: MAX_ATTACHMENTS_PER_SETTLEMENT,
        tooMany: "A payment can have one screenshot",
      };
    }
    const txn = await ownedTransactionQuery.execute({
      id: body.transactionId!,
      userId,
    });
    if (!txn) throw new AppError(404, "Transaction not found");
    return {
      columns: { transactionId: txn.id },
      folder: txn.id,
      count: () => countQuery.execute({ transactionId: txn.id }),
      max: MAX_ATTACHMENTS_PER_TRANSACTION,
      tooMany: `A transaction can have up to ${MAX_ATTACHMENTS_PER_TRANSACTION} files`,
    };
  }

  async upload(userId: number, body: UploadAttachment) {
    const target = await this.#target(userId, body);
    const { file } = body;
    const { data, type } = await readUpload(file);
    const [[count], used] = await Promise.all([
      target.count(),
      this.storageUsed(userId),
    ]);
    if ((count?.n ?? 0) >= target.max) throw new AppError(400, target.tooMany);
    if (used + data.length > USER_STORAGE_QUOTA_BYTES)
      throw new AppError(413, STORAGE_FULL);

    const key = newAttachmentKey(userId, target.folder, type);
    const fileName = cleanFileName(file.name, type);
    await storageService.put(key, data, { contentType: type, fileName });
    try {
      const [row] = await db
        .insert(A)
        .values({
          userId,
          ...target.columns,
          key,
          fileName,
          contentType: type,
          size: data.length,
        })
        .returning();
      return serialize(row!);
    } catch (e) {
      await storageService.delete(key).catch(() => {});
      throw e;
    }
  }

  async #readable(userId: number, id: number) {
    const own = await ownedQuery.execute({ id, userId });
    if (own) return own;
    const [row] = await chatFileQuery.execute({ id });
    if (row && !row.deletedAt) {
      const [room] = await roomQuery.execute({ id: row.roomId });
      if (room && (await roomMembers(room)).includes(userId)) return row.file;
    }
    throw new AppError(404, "File not found");
  }

  async #ownedImage(userId: number, id: number) {
    const row = await ownedQuery.execute({ id, userId });
    const folder = row?.transactionId
      ? row.transactionId
      : row?.splitId
        ? `b${row.splitId}`
        : row?.recurringId
          ? `r${row.recurringId}`
          : null;
    if (!row || folder === null || !row.contentType.startsWith("image/"))
      throw new AppError(404, "Image not found");
    return { ...row, folder };
  }

  async file(userId: number, id: number, proxy = false) {
    const row = await this.#readable(userId, id);
    return storageService.serve(row.key, row, proxy);
  }

  async url(userId: number, id: number) {
    const row = await this.#readable(userId, id);
    return storageService.signedUrl(row.key);
  }

  async bytes(userId: number, id: number) {
    const row = await this.#readable(userId, id);
    if (!row.contentType.startsWith("image/"))
      throw new AppError(404, "Image not found");
    return new Response(await storageService.read(row.key), {
      headers: {
        "Content-Type": row.contentType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  async replace(userId: number, id: number, file: File) {
    const row = await this.#ownedImage(userId, id);
    const { data, type } = await readUpload(file);
    if (!isImageType(type))
      throw new AppError(415, "Only an image can replace an image");
    const used = await this.storageUsed(userId);
    if (used - row.size + data.length > USER_STORAGE_QUOTA_BYTES)
      throw new AppError(413, STORAGE_FULL);

    const key = newAttachmentKey(userId, row.folder, type);
    const fileName = cleanFileName(row.fileName, type);
    await storageService.put(key, data, { contentType: type, fileName });
    const [updated] = await db
      .update(A)
      .set({ key, fileName, contentType: type, size: data.length })
      .where(and(eq(A.id, row.id), eq(A.key, row.key)))
      .returning();
    if (!updated) {
      await storageService.delete(key).catch(() => {});
      throw new AppError(409, "That file changed meanwhile. Try again.");
    }
    await storageService.delete(row.key).catch((error) => {
      console.error(`attachment ${row.id}: old file delete failed`, error);
    });
    return serialize(updated);
  }

  async remove(userId: number, id: number) {
    const rows = await ownedKeyQuery.execute({ id, userId });
    if (!rows.length || !(await removeRows(rows)))
      throw new AppError(404, "File not found");
  }

  async byTransaction(transactionIds: number[]) {
    const out = new Map<number, AttachmentInfo[]>();
    if (!transactionIds.length) return out;
    const rows = await byTransactionsQuery.execute({ ids: transactionIds });
    for (const r of rows) {
      const list = out.get(r.transactionId!) ?? [];
      list.push(serialize(r));
      out.set(r.transactionId!, list);
    }
    return out;
  }

  async storeForChat(userId: number, file: File) {
    const { data, type } = await readUpload(file);
    if (
      (await this.storageUsed(userId)) + data.length >
      USER_STORAGE_QUOTA_BYTES
    )
      throw new AppError(413, STORAGE_FULL);
    const key = newAttachmentKey(userId, "chat", type);
    const fileName = cleanFileName(file.name, type);
    await storageService.put(key, data, { contentType: type, fileName });
    return {
      userId,
      key,
      fileName,
      contentType: type,
      size: data.length,
      discard: () => storageService.delete(key).catch(() => {}),
      link: (chatMessageId: number) =>
        db.insert(A).values({
          userId,
          chatMessageId,
          key,
          fileName,
          contentType: type,
          size: data.length,
        }),
    };
  }

  async byMessage(messageIds: number[]) {
    const out = new Map<number, AttachmentInfo>();
    if (!messageIds.length) return out;
    const rows = await byMessagesQuery.execute({ ids: messageIds });
    for (const r of rows) out.set(r.chatMessageId!, serialize(r));
    return out;
  }

  async removeForMessage(messageId: number) {
    const rows = await ofMessageQuery.execute({ messageId });
    if (rows.length) await removeRows(rows);
  }

  async bySettlement(settlementIds: number[]) {
    const out = new Map<number, AttachmentInfo[]>();
    if (!settlementIds.length) return out;
    const rows = await bySettlementsQuery.execute({ ids: settlementIds });
    for (const r of rows) {
      const list = out.get(r.settlementId!) ?? [];
      list.push(serialize(r));
      out.set(r.settlementId!, list);
    }
    return out;
  }

  async storageUsed(userId: number) {
    const [row] = await usedQuery.execute({ userId });
    return Number(row?.bytes ?? 0);
  }

  async keysOf(userId: number) {
    const rows = await keysQuery.execute({ userId });
    return rows.map((r) => r.key);
  }

  async deleteStoredObjects(keys: string[]) {
    for (const key of keys)
      await storageService.delete(key).catch((error) => {
        console.error(`storage delete failed: ${key}`, error);
      });
  }

  async sweepOrphans() {
    const rows = await orphansQuery.execute();
    return rows.length ? removeRows(rows) : 0;
  }

  startSweep() {
    if (this.#sweepTimer) return;
    const run = () => this.sweepOrphans().catch(console.error);
    run();
    this.#sweepTimer = setInterval(run, 60 * 60 * 1000);
    (this.#sweepTimer as { unref?: () => void }).unref?.();
  }
}

export const attachmentService = new AttachmentService();
