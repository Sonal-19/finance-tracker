import { txnTypes } from "$/db/schema";
import { tEnum } from "$/lib/utils/schema";
import { t } from "elysia";

import { tAmount, tDate } from "./_common";

export const MAX_IMPORT_ROWS = 200;

// One line of a bank statement.
const ImportRowSchema = t.Object({
  date: tDate,
  type: tEnum(txnTypes),
  amount: tAmount,
  description: t.String({ minLength: 1, maxLength: 200 }),
  // The bank's own reference. With one, the same line is never added twice.
  ref: t.Optional(t.String({ minLength: 1, maxLength: 80 })),
  categoryId: t.Optional(t.Integer({ minimum: 1 })),
});

export const ImportSchema = t.Object({
  rows: t.Array(ImportRowSchema, { minItems: 1, maxItems: MAX_IMPORT_ROWS }),
  accountId: t.Optional(t.Integer({ minimum: 1 })),
  bookId: t.Optional(t.Integer({ minimum: 1 })),
  // Add lines that look like existing entries too.
  includeSimilar: t.Optional(t.Boolean()),
});

export type ImportBody = typeof ImportSchema.static;
export type ImportRow = ImportBody["rows"][number];
