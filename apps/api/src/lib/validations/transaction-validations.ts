import { txnTypes } from "$/db/schema";
import { foreignCurrencies } from "$/lib/services/fx-service";
import { tEnum } from "$/lib/utils/schema";
import { tClientId, tSyncMeta } from "$/lib/utils/sync";
import { t } from "elysia";

import { tAmount, tDate, tNote } from "./_common";

export const currencies = ["INR", ...foreignCurrencies] as const;
export type Currency = (typeof currencies)[number];

export const TxnFilterQuerySchema = t.Object({
  type: t.Optional(tEnum(txnTypes)),
  categoryIds: t.Optional(t.String()),
  accountId: t.Optional(t.Numeric({ minimum: 1 })),
  agentId: t.Optional(t.Numeric({ minimum: 1 })),
  bookId: t.Optional(t.Numeric({ minimum: 1 })),
  eventId: t.Optional(t.Numeric({ minimum: 0 })),
  from: t.Optional(tDate),
  to: t.Optional(tDate),
  q: t.Optional(t.String({ maxLength: 100 })),
  minAmount: t.Optional(t.Numeric({ minimum: 0 })),
  maxAmount: t.Optional(t.Numeric()),
});
export const ListTxnQuerySchema = t.Composite([
  TxnFilterQuerySchema,
  t.Object({
    limit: t.Optional(t.Numeric({ minimum: 1 })),
    offset: t.Optional(t.Numeric({ minimum: 0 })),
    sort: t.Optional(tEnum(["newest", "oldest", "largest", "smallest"])),
  }),
]);
export const TxnSummaryQuerySchema = t.Composite([
  TxnFilterQuerySchema,
  t.Object({
    prevFrom: t.Optional(tDate),
    prevTo: t.Optional(tDate),
  }),
]);

const txnBody = t.Object({
  type: tEnum(txnTypes),
  amount: tAmount,
  currency: t.Optional(tEnum(currencies)),
  fxRate: t.Optional(t.Number({ exclusiveMinimum: 0, maximum: 100_000 })),
  categoryId: t.Integer({ minimum: 1 }),
  date: tDate,
  accountId: t.Optional(t.Integer({ minimum: 1 })),
  bookId: t.Optional(t.Integer({ minimum: 1 })),
  eventId: t.Optional(t.Nullable(t.Integer({ minimum: 1 }))),
  note: tNote(500),
});
export const CreateTxnSchema = t.Composite([
  txnBody,
  t.Object({ clientId: tClientId, confirmSimilar: t.Optional(t.Boolean()) }),
]);
export const UpdateTxnSchema = t.Composite([
  t.Partial(txnBody),
  t.Object(tSyncMeta),
]);

export type TxnFilterQuery = typeof TxnFilterQuerySchema.static;
export type ListTxnQuery = typeof ListTxnQuerySchema.static;
export type TxnSummaryQuery = typeof TxnSummaryQuerySchema.static;
export type CreateTxn = typeof CreateTxnSchema.static;
export type UpdateTxn = typeof UpdateTxnSchema.static;
