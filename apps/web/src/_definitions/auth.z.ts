import { z } from "zod";

import { normalizeUsername, usernameProblem } from "@/lib/username";

export const zLoginId = z
  .string()
  .trim()
  .min(1, "Enter your email or username");
export const zLoginPassword = z.string().min(1, "Enter your password");

export const zFullName = z
  .string()
  .trim()
  .min(2, "At least 2 characters")
  .max(80, "At most 80 characters");

export const zUsername = z.string().superRefine((raw, ctx) => {
  const problem = usernameProblem(normalizeUsername(raw));
  if (problem) ctx.addIssue({ code: "custom", message: problem });
});

export const toLoginId = (raw: string) => raw.trim().replace(/^@/, "");
