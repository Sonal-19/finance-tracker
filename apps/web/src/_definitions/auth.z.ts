import { z } from "zod";

import { normalizeUsername, usernameProblem } from "@/lib/username";

// Mirrors apps/api/src/lib/validations/auth-validations.ts.

export const zLoginId = z
  .string()
  .trim()
  .min(1, "Enter your email or username");
export const zLoginPassword = z.string().min(1, "Enter your password");

/** Same limits as the API's RegisterSchema `name`. */
export const zFullName = z
  .string()
  .trim()
  .min(2, "At least 2 characters")
  .max(80, "At most 80 characters");

/** Local username rules (format and length); availability is checked
 * against the API separately. */
export const zUsername = z.string().superRefine((raw, ctx) => {
  const problem = usernameProblem(normalizeUsername(raw));
  if (problem) ctx.addIssue({ code: "custom", message: problem });
});

/** "@name" or "you@x" as typed → what the login route takes. */
export const toLoginId = (raw: string) => raw.trim().replace(/^@/, "");
