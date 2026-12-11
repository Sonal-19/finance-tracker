import { t } from "elysia";

export const ListAttachmentsQuerySchema = t.Object({
  transactionId: t.Numeric({ minimum: 1 }),
});
/** Exactly one of `transactionId` / `settlementId` (a payment screenshot). */
export const UploadAttachmentSchema = t.Object({
  transactionId: t.Optional(t.Numeric({ minimum: 1 })),
  settlementId: t.Optional(t.Numeric({ minimum: 1 })),
  file: t.File(),
});
export const ReplaceAttachmentSchema = t.Object({ file: t.File() });

export type UploadAttachment = typeof UploadAttachmentSchema.static;
