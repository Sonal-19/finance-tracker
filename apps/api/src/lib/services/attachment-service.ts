import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "$/db";
import { anyOf, p } from "$/db/prepared";
import {
  attachmentsTable as A,
  chatMessagesTable as M,
  type SelectAttachment,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import type {
  ListAttachmentsQuery,
  UploadAttachment,
} from "$/lib/validations/attachment-validations";
import { roomQuery } from "./chat/queries";
import { roomMembers } from "./chat-service";
import { storageService } from "./storage-service";

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
/** Also the limit for a bill and for a recurring rule. */
const MAX_ATTACHMENTS_PER_TRANSACTION = 5;
/** A settlement keeps one payment screenshot. */
const MAX_ATTACHMENTS_PER_SETTLEMENT = 1;
/** Everything one user may keep in storage. */
const USER_STORAGE_QUOTA_BYTES = 500 * 1024 * 1024;

const TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
} as const;
type AttachmentType = keyof typeof TYPES;

const startsWith = (b: Uint8Array, sig: number[], at = 0) =>
  sig.every((v, i) => b[at + i] === v);

/** The real type, read from the file's first bytes (the name and the type
 * the browser claims are not trusted). Null = not something we store. */
export function sniffType(b: Uint8Array): AttachmentType | null {
  if (startsWith(b, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return "image/png";
  if (
    startsWith(b, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(b, [0x57, 0x45, 0x42, 0x50], 8)
  )
    return "image/webp";
  if (startsWith(b, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf";
  return null;
}

const WEBP_QUALITY = 80;
/** Longest side kept. Plenty to read a bill, a fraction of a phone photo. */
const MAX_IMAGE_SIDE = 2560;
/** Refuse to decode anything larger (a small file can claim a huge canvas). */
const MAX_IMAGE_PIXELS = 64_000_000;

export const isImageType = (type: AttachmentType) => type.startsWith("image/");

/**
 * Every uploaded image is stored as WebP (quality 80, EXIF rotation applied,
 * scaled down when huge) through Bun's built-in image pipeline, whatever
 * format it arrived in. Throws a `Bun.Image` error (`error.code`) when the
 * bytes aren't a readable image.
 */
function compressImage(data: Uint8Array) {
  return new Bun.Image(data, { maxPixels: MAX_IMAGE_PIXELS })
    .resize(MAX_IMAGE_SIDE, MAX_IMAGE_SIDE, {
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: WEBP_QUALITY })
    .bytes();
}

/** A display name that is safe in a header and ends in the real extension. */
function cleanFileName(name: string, type: AttachmentType) {
  const base =
    name
      .replace(/\.[a-z0-9]{1,5}$/i, "")
      // biome-ignore lint/suspicious/noControlCharactersInRegex: stripping them is the point
      .replace(/[\x00-\x1f\x7f/\\]/g, "")
      .trim()
      .slice(0, 80) || "attachment";
  return `${base}.${TYPES[type]}`;
}

/** `folder` is the transaction id, `s<id>` for a settlement, `chat` for a
 * file sent in a chat. */
const newAttachmentKey = (
  userId: number,
  folder: number | string,
  type: AttachmentType,
) => `attachments/${userId}/${folder}/${crypto.randomUUID()}.${TYPES[type]}`;

/** What the web needs to list a file; the storage key never leaves the API. */
const serialize = (a: SelectAttachment) => ({
  id: a.id,
  fileName: a.fileName,
  contentType: a.contentType,
  size: a.size,
  createdAt: a.createdAt,
  /** Changes when the file is replaced (a crop), so the web reloads it. */
  v: Bun.hash(a.key).toString(36).slice(0, 8),
});
export type AttachmentInfo = ReturnType<typeof serialize>;

const ownedQuery = db.query.attachmentsTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("attachment_owned");

const listQuery = db.query.attachmentsTable
  .findMany({
    where: { userId: p("userId"), transactionId: p("transactionId") },
    orderBy: { id: "asc" },
  })
  .prepare("attachment_list");

const splitListQuery = db.query.attachmentsTable
  .findMany({
    where: { userId: p("userId"), splitId: p("splitId") },
    orderBy: { id: "asc" },
  })
  .prepare("attachment_split_list");

const recurringListQuery = db.query.attachmentsTable
  .findMany({
    where: { userId: p("userId"), recurringId: p("recurringId") },
    orderBy: { id: "asc" },
  })
  .prepare("attachment_recurring_list");

const ownedSplitQuery = db.query.splitsTable
  .findFirst({
    where: { id: p("id"), userId: p("userId") },
    columns: { id: true },
  })
  .prepare("attachment_owned_split");

const splitCountQuery = db
  .select({ n: sql<number>`count(*)::int` })
  .from(A)
  .where(eq(A.splitId, p("splitId")))
  .prepare("attachment_split_count");

const ownedRecurringQuery = db.query.recurringRulesTable
  .findFirst({
    where: { id: p("id"), userId: p("userId") },
    columns: { id: true },
  })
  .prepare("attachment_owned_recurring");

const recurringCountQuery = db
  .select({ n: sql<number>`count(*)::int` })
  .from(A)
  .where(eq(A.recurringId, p("recurringId")))
  .prepare("attachment_recurring_count");

const ownedTransactionQuery = db.query.transactionsTable
  .findFirst({
    where: { id: p("id"), userId: p("userId") },
    columns: { id: true },
  })
  .prepare("attachment_owned_transaction");

const countQuery = db
  .select({ n: sql<number>`count(*)::int` })
  .from(A)
  .where(eq(A.transactionId, p("transactionId")))
  .prepare("attachment_count");

const ownedSettlementQuery = db.query.settlementsTable
  .findFirst({
    where: { id: p("id"), userId: p("userId") },
    columns: { id: true },
  })
  .prepare("attachment_owned_settlement");

const settlementCountQuery = db
  .select({ n: sql<number>`count(*)::int` })
  .from(A)
  .where(eq(A.settlementId, p("settlementId")))
  .prepare("attachment_settlement_count");

const bySettlementsQuery = db
  .select()
  .from(A)
  .where(anyOf(A.settlementId, "ids"))
  .orderBy(A.id)
  .prepare("attachment_by_settlements");

const usedQuery = db
  .select({ bytes: sql<string>`coalesce(sum(${A.size}), 0)` })
  .from(A)
  .where(eq(A.userId, p("userId")))
  .prepare("attachment_storage_used");

const STORAGE_FULL = "Your storage is full. Remove some older files first.";

/** The upload's bytes as they will be stored: the type sniffed from the
 * bytes, images re-encoded to WebP, PDFs untouched. */
const ownedKeyQuery = db
  .select({ id: A.id, key: A.key })
  .from(A)
  .where(and(eq(A.id, p("id")), eq(A.userId, p("userId"))))
  .prepare("attachment_owned_key");

const byTransactionsQuery = db
  .select()
  .from(A)
  .where(anyOf(A.transactionId, "ids"))
  .orderBy(A.id)
  .prepare("attachment_by_transactions");

const keysQuery = db
  .select({ key: A.key })
  .from(A)
  .where(eq(A.userId, p("userId")))
  .prepare("attachment_keys");

const orphansQuery = db
  .select({ id: A.id, key: A.key })
  .from(A)
  .where(
    and(
      isNull(A.transactionId),
      isNull(A.settlementId),
      isNull(A.chatMessageId),
      isNull(A.splitId),
      isNull(A.recurringId),
    ),
  )
  .limit(500)
  .prepare("attachment_orphans");

/** A chat file with the room of its message (any member may read it). */
const chatFileQuery = db
  .select({ file: A, roomId: M.roomId, deletedAt: M.deletedAt })
  .from(A)
  .innerJoin(M, eq(M.id, A.chatMessageId))
  .where(eq(A.id, p("id")))
  .limit(1)
  .prepare("attachment_chat_file");

const byMessagesQuery = db
  .select()
  .from(A)
  .where(anyOf(A.chatMessageId, "ids"))
  .orderBy(A.id)
  .prepare("attachment_by_messages");

const ofMessageQuery = db
  .select({ id: A.id, key: A.key })
  .from(A)
  .where(eq(A.chatMessageId, p("messageId")))
  .prepare("attachment_of_message");

const deleteRowsQuery = db
  .delete(A)
  .where(anyOf(A.id, "ids"))
  .prepare("attachment_delete_rows");

async function readUpload(file: File) {
  if (file.size > MAX_ATTACHMENT_BYTES)
    throw new AppError(413, "Files can be up to 10 MB");
  const data = new Uint8Array(await file.arrayBuffer());
  const type = sniffType(data);
  if (!type)
    throw new AppError(
      415,
      "Only JPG, PNG, WebP images and PDFs can be attached",
    );
  if (!isImageType(type)) return { data, type };
  try {
    return { data: await compressImage(data), type: "image/webp" as const };
  } catch (e) {
    if ((e as { code?: string }).code === "ERR_IMAGE_TOO_MANY_PIXELS")
      throw new AppError(413, "That image is too large to process");
    throw new AppError(415, "That image couldn't be read. Try another photo.");
  }
}

async function removeRows(rows: { id: number; key: string }[]) {
  const gone: number[] = [];
  for (const r of rows) {
    try {
      await storageService.delete(r.key);
      gone.push(r.id);
    } catch (error) {
      // Keep the row so the next sweep tries again.
      console.error(`attachment ${r.id}: storage delete failed`, error);
    }
  }
  if (gone.length) await deleteRowsQuery.execute({ ids: gone });
  return gone.length;
}

/** Bills and receipts kept with a transaction (images and PDFs). */
class AttachmentService {
  #sweepTimer: ReturnType<typeof setInterval> | undefined;

  /** One owner's files: a transaction, a bill or a recurring rule. */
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

  /** What an upload is for: the user's transaction, settlement, bill or
   * recurring rule. */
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
      // e.g. the transaction or payment was deleted meanwhile: don't leave the file behind.
      await storageService.delete(key).catch(() => {});
      throw e;
    }
  }

  /** The user's own file, or a chat file in a room they're a member of
   * (while its message isn't deleted). */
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

  /** The user's own image on a transaction, bill or rule, with the
   * storage folder its replacement goes in. */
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

  /** The file itself (a redirect to a short-lived signed URL on R2). */
  async file(userId: number, id: number) {
    const row = await this.#readable(userId, id);
    return storageService.serve(row.key, row);
  }

  /** A short-lived signed link; null when files are kept on local disk. */
  async url(userId: number, id: number) {
    const row = await this.#readable(userId, id);
    return storageService.signedUrl(row.key);
  }

  /** An image's bytes from this origin, so a device can crop it on a canvas. */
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

  /** Replaces an image with an edited copy (a crop); same row, new object. */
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
      // Removed or replaced meanwhile: keep what is there.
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

  /** Attachments of the given transactions, grouped by transaction id. */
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

  /**
   * A file sent in a chat, stored before its message is saved (checked,
   * re-encoded and counted against the sender's quota like any upload).
   * `link` then ties it to the message; `discard` drops it when the
   * message couldn't be saved.
   */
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

  /** Files of the given chat messages, by message id (one each). */
  async byMessage(messageIds: number[]) {
    const out = new Map<number, AttachmentInfo>();
    if (!messageIds.length) return out;
    const rows = await byMessagesQuery.execute({ ids: messageIds });
    for (const r of rows) out.set(r.chatMessageId!, serialize(r));
    return out;
  }

  /** A chat message deleted for everyone: its file goes now. */
  async removeForMessage(messageId: number) {
    const rows = await ofMessageQuery.execute({ messageId });
    if (rows.length) await removeRows(rows);
  }

  /** Screenshots of the given settlements, grouped by settlement id. */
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

  /** Keys of everything a user stored, read before the account is deleted
   * (the rows cascade away with the user). */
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

  /**
   * Removes files whose transaction (settlement, message, bill or rule) was deleted. Transactions are deleted from
   * many places (directly, with a split, with a recurring cleanup), so instead
   * of hooking each one the foreign key nulls `transaction_id` and this
   * collects what is left.
   */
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
