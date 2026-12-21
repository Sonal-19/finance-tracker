import { ownShareModes, sharedSplitDecisions, splitMethods } from "$/db/schema";
import { tEnum } from "$/lib/utils/schema";
import { tClientId, tSyncMeta } from "$/lib/utils/sync";
import { t } from "elysia";

import { tAmount, tDate, tNote } from "./_common";

const nullableId = t.Optional(t.Nullable(t.Integer({ minimum: 1 })));

const splitBody = t.Object({
  description: t.String({ minLength: 1, maxLength: 120 }),
  total: tAmount,
  date: tDate,
  groupId: nullableId,
  /** null / omitted = the user paid */
  paidByPersonId: nullableId,
  method: tEnum(splitMethods),
  participants: t.Array(
    t.Object({
      /** null = the user */
      personId: t.Nullable(t.Integer({ minimum: 1 })),
      value: t.Optional(t.Number({ minimum: 0 })),
    }),
    { minItems: 1, maxItems: 100 },
  ),
  categoryId: nullableId,
  /** `skipped` = don't book the user's own share as an expense. */
  ownShare: t.Optional(tEnum(ownShareModes)),
  /** Account the user's share is recorded against (null = default account). */
  accountId: nullableId,
  eventId: nullableId,
  /** Book the user's share is recorded in (null = default book). */
  bookId: nullableId,
  note: tNote(500),
  /** Turn an existing plain transaction into this split (it's replaced by the user's share). */
  fromTransactionId: t.Optional(t.Integer({ minimum: 1 })),
});

export const ListSplitsQuerySchema = t.Object({
  groupId: t.Optional(t.Numeric()),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 200 })),
});
export const CreateSplitSchema = t.Composite([
  splitBody,
  t.Object({ clientId: tClientId }),
]);
export const UpdateSplitSchema = t.Composite([
  t.Omit(splitBody, ["fromTransactionId"]),
  t.Object(tSyncMeta),
]);
export const SplitDecisionSchema = t.Object({
  decision: tEnum(sharedSplitDecisions),
  /** My expense category for the copy; omitted = keep / match. */
  categoryId: t.Optional(t.Integer({ minimum: 1 })),
  /** `always` also files their future splits in that category here. */
  remember: t.Optional(tEnum(["split", "always"] as const)),
});

export type ListSplitsQuery = typeof ListSplitsQuerySchema.static;
export type CreateSplit = typeof CreateSplitSchema.static;
export type UpdateSplit = typeof UpdateSplitSchema.static;
export type SplitDecision = typeof SplitDecisionSchema.static;
