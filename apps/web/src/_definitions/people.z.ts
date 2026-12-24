import { z } from "zod";

import type { SplitMode } from "@/hooks/use-split-answers";
import type { GroupInput, PersonInput } from "@/hooks/use-splits";
import { normalizeUsername, usernameProblem } from "@/lib/username";

import { zNameInput } from "./form-fields.z";

// Mirrors apps/api/src/lib/validations/people-validations.ts and
// split-group-validations.ts.

export type PersonFormValues = Required<{
  [K in Exclude<keyof PersonInput, "splitMode">]: NonNullable<PersonInput[K]>;
}> & {
  /** null = not chosen yet, or not on the app. */
  splitMode: SplitMode | null;
};

export const zPersonName = zNameInput(60);
export const zPersonPhone = z.string().max(20, "At most 20 characters");
export const zPersonEmail = z
  .string()
  .max(254, "That email is too long")
  .refine(
    (v) => !v.trim() || z.email().safeParse(v.trim()).success,
    "Enter a valid email",
  );

export const isPersonReady = (v: PersonFormValues) =>
  zPersonName.safeParse(v.name).success &&
  zPersonPhone.safeParse(v.phone).success &&
  zPersonEmail.safeParse(v.email).success;

/** "@Rahul_1" as typed → the exact username the API looks up. */
export const toTagUsername = (raw: string) =>
  normalizeUsername(raw).replace(/^@/, "");

/** Someone's @username, with or without the @. */
export const zTagUsername = z.string().superRefine((raw, ctx) => {
  const problem = usernameProblem(toTagUsername(raw));
  if (problem) ctx.addIssue({ code: "custom", message: problem });
});

export type GroupFormValues = GroupInput;

export const zGroupName = zNameInput(60);
export const zGroupMembers = z
  .array(z.number())
  .max(100, "At most 100 people in a group");

export const isGroupReady = (v: GroupFormValues) =>
  zGroupName.safeParse(v.name).success &&
  zGroupMembers.safeParse(v.memberIds).success;
