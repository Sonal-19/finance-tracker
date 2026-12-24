import { z } from "zod";

export { zFullName as zProfileName } from "./auth.z";
export { matches, zNewPassword } from "./form-fields.z";

const PROFILE_UPI = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.]{1,63}$/;

export const toProfileUpi = (raw: string) => raw.trim().toLowerCase();

export const zProfileUpi = z
  .string()
  .max(100, "At most 100 characters")
  .refine(
    (v) => !toProfileUpi(v) || PROFILE_UPI.test(toProfileUpi(v)),
    "That doesn't look like a UPI ID (e.g. name@okaxis).",
  );

export const zCurrentPassword = z
  .string()
  .min(1, "Enter your current password");

export const zConfirmDelete = z.string().min(1, "Enter your password");

export const zPasskeyTitle = z.string().max(60, "At most 60 characters");
