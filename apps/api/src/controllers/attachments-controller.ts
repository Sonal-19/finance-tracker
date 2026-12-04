import { and, eq, sql } from "drizzle-orm";
import Elysia, { t } from "elysia";
import { db } from "$/db";
import { attachmentsTable, transactionsTable } from "$/db/schema";
import {
  type AttachmentType,
  cleanFileName,
  compressImage,
  deleteAttachment,
  isImageType,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_TRANSACTION,
  newAttachmentKey,
  serializeAttachment,
  sniffType,
  storageUsed,
  USER_STORAGE_QUOTA_BYTES,
} from "$/lib/services/attachment-service";
import { storageService } from "$/lib/services/storage-service";
import { fail, ok } from "$/lib/utils";
import { protectedUser } from "$/pre-processor";

const A = attachmentsTable;
const tId = t.Object({ id: t.Numeric() });

async function ownedTransactionId(userId: number, id: number) {
  const [row] = await db
    .select({ id: transactionsTable.id })
    .from(transactionsTable)
    .where(
      and(eq(transactionsTable.id, id), eq(transactionsTable.userId, userId)),
    )
    .limit(1);
  return row?.id;
}

type Upload =
  | { data: Uint8Array; type: AttachmentType }
  | { error: string; code: 413 | 415 };

/** The upload's bytes as they will be stored: the type sniffed from the
 * bytes, images re-encoded to WebP, PDFs untouched. */
async function readUpload(file: File): Promise<Upload> {
  if (file.size > MAX_ATTACHMENT_BYTES)
    return { error: "Files can be up to 10 MB", code: 413 };
  const data = new Uint8Array(await file.arrayBuffer());
  const type = sniffType(data);
  if (!type)
    return {
      error: "Only JPG, PNG, WebP images and PDFs can be attached",
      code: 415,
    };
  if (!isImageType(type)) return { data, type };
  try {
    return { data: await compressImage(data), type: "image/webp" };
  } catch (e) {
    const tooBig =
      (e as { code?: string }).code === "ERR_IMAGE_TOO_MANY_PIXELS";
    return tooBig
      ? { error: "That image is too large to process", code: 413 }
      : { error: "That image couldn't be read. Try another photo.", code: 415 };
  }
}

async function ownedAttachment(userId: number, id: number) {
  const [row] = await db
    .select()
    .from(A)
    .where(and(eq(A.id, id), eq(A.userId, userId)))
    .limit(1);
  return row;
}

/** Bills and receipts kept with a transaction (images and PDFs). */
export const attachmentsController = new Elysia({
  name: "attachments_controller",
  prefix: "/attachments",
})
  .use(protectedUser)
  .get(
    "/",
    async ({ user, query }) => {
      const rows = await db
        .select()
        .from(A)
        .where(
          and(eq(A.userId, user.id), eq(A.transactionId, query.transactionId)),
        )
        .orderBy(A.id);
      return ok(rows.map(serializeAttachment));
    },
    { query: t.Object({ transactionId: t.Numeric({ minimum: 1 }) }) },
  )
  .post(
    "/",
    async ({ user, body, status }) => {
      const transactionId = await ownedTransactionId(
        user.id,
        body.transactionId,
      );
      if (!transactionId) return status(404, fail("Transaction not found"));
      const { file } = body;
      const read = await readUpload(file);
      if ("error" in read) return status(read.code, fail(read.error));
      const { data, type } = read;
      const [[count], used] = await Promise.all([
        db
          .select({ n: sql<number>`count(*)::int` })
          .from(A)
          .where(eq(A.transactionId, transactionId)),
        storageUsed(user.id),
      ]);
      if ((count?.n ?? 0) >= MAX_ATTACHMENTS_PER_TRANSACTION)
        return status(
          400,
          fail(
            `A transaction can have up to ${MAX_ATTACHMENTS_PER_TRANSACTION} files`,
          ),
        );
      if (used + data.length > USER_STORAGE_QUOTA_BYTES)
        return status(
          413,
          fail("Your storage is full. Remove some older files first."),
        );

      const key = newAttachmentKey(user.id, transactionId, type);
      const fileName = cleanFileName(file.name, type);
      await storageService.put(key, data, { contentType: type, fileName });
      try {
        const [row] = await db
          .insert(A)
          .values({
            userId: user.id,
            transactionId,
            key,
            fileName,
            contentType: type,
            size: data.length,
          })
          .returning();
        return ok(serializeAttachment(row!), "File attached");
      } catch (e) {
        // e.g. the transaction was deleted meanwhile: don't leave the file behind.
        await storageService.delete(key).catch(() => {});
        throw e;
      }
    },
    {
      body: t.Object({
        transactionId: t.Numeric({ minimum: 1 }),
        file: t.File(),
      }),
    },
  )
  .get(
    "/:id/file",
    async ({ user, params, status }) => {
      const row = await ownedAttachment(user.id, params.id);
      if (!row) return status(404, fail("File not found"));
      return storageService.serve(row.key, row);
    },
    { params: tId },
  )
  // A short-lived signed link to the file, for the iPhone app to open a
  // PDF in the system viewer (it can't follow `/file` with its Bearer
  // token). Null when files are kept on the server's disk.
  .get(
    "/:id/url",
    async ({ user, params, status }) => {
      const row = await ownedAttachment(user.id, params.id);
      if (!row) return status(404, fail("File not found"));
      return ok({ url: storageService.signedUrl(row.key) });
    },
    { params: tId },
  )
  // The image's bytes from this origin, so the device can draw it on a
  // canvas to crop it (a signed storage URL is cross-origin).
  .get(
    "/:id/bytes",
    async ({ user, params, status }) => {
      const row = await ownedAttachment(user.id, params.id);
      if (!row || !row.contentType.startsWith("image/"))
        return status(404, fail("Image not found"));
      return new Response(await storageService.read(row.key), {
        headers: {
          "Content-Type": row.contentType,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    },
    { params: tId },
  )
  // Replaces an image with an edited copy (a crop); same row, new object.
  .put(
    "/:id/file",
    async ({ user, params, body, status }) => {
      const row = await ownedAttachment(user.id, params.id);
      if (!row?.transactionId || !row.contentType.startsWith("image/"))
        return status(404, fail("Image not found"));
      const read = await readUpload(body.file);
      if ("error" in read) return status(read.code, fail(read.error));
      if (!isImageType(read.type))
        return status(415, fail("Only an image can replace an image"));
      const { data, type } = read;
      const used = await storageUsed(user.id);
      if (used - row.size + data.length > USER_STORAGE_QUOTA_BYTES)
        return status(
          413,
          fail("Your storage is full. Remove some older files first."),
        );

      const key = newAttachmentKey(user.id, row.transactionId, type);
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
        return status(409, fail("That file changed meanwhile. Try again."));
      }
      await storageService.delete(row.key).catch((error) => {
        console.error(`attachment ${row.id}: old file delete failed`, error);
      });
      return ok(serializeAttachment(updated), "Image updated");
    },
    { params: tId, body: t.Object({ file: t.File() }) },
  )
  .delete(
    "/:id",
    async ({ user, params, status }) => {
      if (!(await deleteAttachment(user.id, params.id)))
        return status(404, fail("File not found"));
      return ok(null, "File removed");
    },
    { params: tId },
  );
