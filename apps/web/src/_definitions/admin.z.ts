import { z } from "zod";

import { normalizeUsername } from "@/lib/username";

export { zFullName as zAdminName } from "./auth.z";
export { zEmail as zAdminEmail, zNewPassword } from "./form-fields.z";

export type NewUserFormValues = {
  name: string;
  email: string;
  username: string;
  password: string;
  role: "user" | "admin";
};

export const toNewUserPayload = (v: NewUserFormValues) => ({
  name: v.name.trim(),
  email: v.email,
  username: normalizeUsername(v.username),
  password: v.password,
  role: v.role,
});

export type EditUserFormValues = {
  name: string;
  email: string;
  username: string;
};

export const toEditUserPayload = (
  v: EditUserFormValues,
  was: EditUserFormValues,
) => {
  const username = normalizeUsername(v.username);
  return {
    ...(v.name.trim() !== was.name && { name: v.name.trim() }),
    ...(v.email.trim() !== was.email && { email: v.email.trim() }),
    ...(username !== was.username && { username }),
  };
};

export const zDeleteConfirm = (username: string) =>
  z
    .string()
    .max(40, "At most 40 characters")
    .refine(
      (v) => normalizeUsername(v) === username,
      `Type ${username} exactly`,
    );
