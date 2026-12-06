import { z } from "zod";

// Input-level schemas shared by many forms: they check what the user typed
// (strings). The API still validates the request. Import modules directly
// (`@/_definitions/auth.z`): there is no barrel, so a screen loads only the
// schemas it uses, and only with its own lazy chunk.

/** The first message of a field's errors, whether a validator returned a
 * string or a Standard Schema issue. */
export function firstError(errors: readonly unknown[]): string | null {
  const e = errors[0];
  if (!e) return null;
  if (typeof e === "string") return e;
  return (e as { message?: string }).message ?? String(e);
}

/** Same limits as the API's `tEmail`. */
export const zEmail = z
  .string()
  .trim()
  .min(1, "Enter your email")
  .max(254, "That email is too long")
  .pipe(z.email("Enter a valid email"));

/** Same limits as the API's `tPassword`. */
export const zNewPassword = z
  .string()
  .min(8, "At least 8 characters")
  .max(128, "At most 128 characters");

/** A 6-digit emailed code. */
export const zOtp = z.string().regex(/^\d{6}$/, "Enter the 6-digit code");

/** Confirm-password validator: pair with `onChangeListenTo: [field]`. */
export const matches =
  (field: string, message = "Passwords do not match") =>
  ({
    value,
    fieldApi,
  }: {
    value: string;
    fieldApi: { form: { getFieldValue: (name: never) => unknown } };
  }) =>
    value && value !== fieldApi.form.getFieldValue(field as never)
      ? message
      : undefined;
