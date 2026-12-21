import { bookStatuses, bookTotals } from "$/db/schema";
import { tEnum } from "$/lib/utils/schema";
import { t } from "elysia";

import { tColor, tIcon, tNote } from "./_common";

export const CreateBookSchema = t.Object({
  name: t.String({ minLength: 1, maxLength: 40 }),
  icon: tIcon,
  color: tColor,
  note: tNote(300),
  /** `separate` keeps the book out of the user's own income/expense totals. */
  totals: tEnum(bookTotals),
});
export const UpdateBookSchema = t.Composite([
  t.Partial(CreateBookSchema),
  t.Object({ status: t.Optional(tEnum(bookStatuses)) }),
]);

export type CreateBook = typeof CreateBookSchema.static;
export type UpdateBook = typeof UpdateBookSchema.static;
