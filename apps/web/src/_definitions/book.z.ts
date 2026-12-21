import type { BookInput } from "@/hooks/use-books";

import { toNote, zNameInput, zNoteInput } from "./form-fields.z";

// Mirrors apps/api/src/lib/validations/book-validations.ts.

export type BookFormValues = Omit<BookInput, "note"> & { note: string };

export const zBookName = zNameInput(40);
export const zBookNote = zNoteInput(300);

export const isBookReady = (v: BookFormValues) =>
  zBookName.safeParse(v.name).success;

/** Today's request body (the name is sent as typed). */
export const toBookPayload = (v: BookFormValues): BookInput => ({
  name: v.name,
  icon: v.icon,
  color: v.color,
  note: toNote(v.note),
  totals: v.totals,
});
