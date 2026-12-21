import { accountStatuses, accountTypes } from "$/db/schema";
import { tEnum } from "$/lib/utils/schema";
import { tClientId } from "$/lib/utils/sync";
import { t } from "elysia";

import { tAmount, tColor, tDate, tIcon, tNote } from "./_common";

export const CreateAccountSchema = t.Object({
  name: t.String({ minLength: 1, maxLength: 40 }),
  type: tEnum(accountTypes),
  icon: tIcon,
  color: tColor,
  /** Negative for a credit card that already has dues. */
  openingBalance: t.Integer({
    minimum: -100_000_000_000,
    maximum: 100_000_000_000,
  }),
});
export const UpdateAccountSchema = t.Composite([
  t.Partial(CreateAccountSchema),
  t.Object({ status: t.Optional(tEnum(accountStatuses)) }),
]);

export const ListTransfersQuerySchema = t.Object({
  accountId: t.Optional(t.Numeric({ minimum: 1 })),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 200 })),
});
export const CreateTransferSchema = t.Object({
  fromAccountId: t.Integer({ minimum: 1 }),
  toAccountId: t.Integer({ minimum: 1 }),
  amount: tAmount,
  date: t.Optional(tDate),
  note: tNote(200),
  clientId: tClientId,
});

export type CreateAccount = typeof CreateAccountSchema.static;
export type UpdateAccount = typeof UpdateAccountSchema.static;
export type ListTransfersQuery = typeof ListTransfersQuerySchema.static;
export type CreateTransfer = typeof CreateTransferSchema.static;
