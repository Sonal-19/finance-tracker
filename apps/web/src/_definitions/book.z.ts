import type { BookInput } from "@/hooks/use-books";

import { toNote, zNameInput, zNoteInput } from "./form-fields.z";

export type BookFormValues = Omit<BookInput, "note"> & { note: string };

export const zBookName = zNameInput(40);
export const zBookNote = zNoteInput(300);

export const isBookReady = (v: BookFormValues) =>
  zBookName.safeParse(v.name).success;

export const toBookPayload = (v: BookFormValues): BookInput => ({
  name: v.name,
  icon: v.icon,
  color: v.color,
  note: toNote(v.note),
  totals: v.totals,
});
