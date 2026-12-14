import { t } from "elysia";

/** Exactly one owner: a transaction, a bill (`splitId`) or a recurring rule. */
export const ListAttachmentsQuerySchema = t.Object({
  transactionId: t.Optional(t.Numeric({ minimum: 1 })),
  splitId: t.Optional(t.Numeric({ minimum: 1 })),
  recurringId: t.Optional(t.Numeric({ minimum: 1 })),
});
/** Exactly one of `transactionId` / `settlementId` (a payment screenshot) /
 * `splitId` (a bill) / `recurringId` (a recurring rule). */
export const UploadAttachmentSchema = t.Object({
  transactionId: t.Optional(t.Numeric({ minimum: 1 })),
  settlementId: t.Optional(t.Numeric({ minimum: 1 })),
  splitId: t.Optional(t.Numeric({ minimum: 1 })),
  recurringId: t.Optional(t.Numeric({ minimum: 1 })),
  file: t.File(),
});
export const ReplaceAttachmentSchema = t.Object({ file: t.File() });

export type ListAttachmentsQuery = typeof ListAttachmentsQuerySchema.static;
export type UploadAttachment = typeof UploadAttachmentSchema.static;
