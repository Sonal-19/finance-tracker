import { t } from "elysia";

export const ListAttachmentsQuerySchema = t.Object({
  transactionId: t.Numeric({ minimum: 1 }),
});
export const UploadAttachmentSchema = t.Object({
  transactionId: t.Numeric({ minimum: 1 }),
  file: t.File(),
});
export const ReplaceAttachmentSchema = t.Object({ file: t.File() });

export type UploadAttachment = typeof UploadAttachmentSchema.static;
