import { shareAttachmentModes, sharePayButtonModes } from "$/db/schema";
import { tEnum } from "$/lib/utils/schema";
import { t } from "elysia";

import { tAmount, tDate, tId } from "./_common";

/** `name@bank`, as printed on any UPI app's profile. */
export const UPI_ID_PATTERN =
  "^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$";
export const tUpiId = t.Optional(
  t.Nullable(t.String({ pattern: UPI_ID_PATTERN })),
);
/** A string sets or changes it, null removes it, omitted keeps it. */
export const tSharePassword = t.Optional(
  t.Nullable(t.String({ minLength: 4, maxLength: 64 })),
);

export const ShareSchema = t.Object({
  title: t.Optional(t.Nullable(t.String({ maxLength: 80 }))),
  message: t.Optional(t.Nullable(t.String({ maxLength: 300 }))),
  fromDate: t.Optional(t.Nullable(tDate)),
  toDate: t.Optional(t.Nullable(tDate)),
  expiresOn: t.Optional(t.Nullable(tDate)),
  password: tSharePassword,
  upiId: tUpiId,
  payeeName: t.Optional(t.Nullable(t.String({ maxLength: 60 }))),
  attachments: t.Optional(tEnum(shareAttachmentModes)),
  payButton: t.Optional(tEnum(sharePayButtonModes)),
});
export const CreateShareSchema = t.Composite([
  t.Object({ bookId: t.Integer({ minimum: 1 }) }),
  ShareSchema,
]);
export const ListSharesQuerySchema = t.Object({
  bookId: t.Optional(t.Numeric({ minimum: 1 })),
});
export const ConfirmClaimSchema = t.Object({
  /** Omitted = the user's default account. */
  accountId: t.Optional(t.Integer({ minimum: 1 })),
});

/* ---------- public (anyone with the link) ---------- */

export const TokenParams = t.Object({
  token: t.String({ minLength: 6, maxLength: 64 }),
});
export const TokenIdParams = t.Composite([TokenParams, t.Object({ id: tId })]);
export const UnlockSchema = t.Object({
  password: t.String({ minLength: 1, maxLength: 64 }),
});
export const PaymentClaimSchema = t.Object({
  amount: tAmount,
  payerName: t.Optional(t.Nullable(t.String({ maxLength: 60 }))),
  reference: t.Optional(t.Nullable(t.String({ maxLength: 40 }))),
});
export const ShareCsvQuerySchema = t.Object({
  /** `1,2`: only that spending, as the page shows it. */
  categories: t.Optional(t.String({ maxLength: 500 })),
});

export type ShareBody = typeof ShareSchema.static;
export type CreateShare = typeof CreateShareSchema.static;
export type PaymentClaim = typeof PaymentClaimSchema.static;
