import { settlementDirections } from "$/db/schema";
import { tEnum } from "$/lib/utils/schema";
import { tClientId } from "$/lib/utils/sync";
import { t } from "elysia";

import { tAmount, tDate, tNote } from "./_common";

export const CreateSettlementSchema = t.Object({
  personId: t.Integer({ minimum: 1 }),
  /** The group it was recorded from, so its card lands in that group's chat. */
  groupId: t.Optional(t.Nullable(t.Integer({ minimum: 1 }))),
  direction: tEnum(settlementDirections),
  amount: tAmount,
  date: t.Optional(tDate),
  note: tNote(200),
  clientId: tClientId,
});

export type CreateSettlement = typeof CreateSettlementSchema.static;
