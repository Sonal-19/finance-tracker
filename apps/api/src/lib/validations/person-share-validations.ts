import { shareParticipantModes, sharePayButtonModes } from "$/db/schema";
import { tEnum } from "$/lib/utils/schema";
import { t } from "elysia";

import { tAmount, tDate } from "./_common";
import { tSharePassword, tUpiId } from "./share-validations";

export const PersonShareSchema = t.Object({
  message: t.Optional(t.Nullable(t.String({ maxLength: 300 }))),
  expiresOn: t.Optional(t.Nullable(tDate)),
  password: tSharePassword,
  upiId: tUpiId,
  payeeName: t.Optional(t.Nullable(t.String({ maxLength: 60 }))),
  payButton: t.Optional(tEnum(sharePayButtonModes)),
  /** `hidden` = only the viewer's own share of each bill. */
  participants: t.Optional(tEnum(shareParticipantModes)),
});
export const CreatePersonShareSchema = t.Composite([
  t.Object({ personId: t.Integer({ minimum: 1 }) }),
  PersonShareSchema,
]);
export const ListPersonSharesQuerySchema = t.Object({
  personId: t.Optional(t.Numeric({ minimum: 1 })),
});
export const SettlementClaimSchema = t.Object({
  amount: tAmount,
  reference: t.Optional(t.Nullable(t.String({ maxLength: 40 }))),
  note: t.Optional(t.Nullable(t.String({ maxLength: 120 }))),
});

export type PersonShareBody = typeof PersonShareSchema.static;
export type CreatePersonShare = typeof CreatePersonShareSchema.static;
export type SettlementClaim = typeof SettlementClaimSchema.static;
