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

/** Paise cap, same as the API's `tAmount` (₹1,000 crore). */
export const AMOUNT_MAX = 100_000_000_000;

/** Rupees as typed ("1250.5") → paise; 0 when empty or not a number. */
export const inputToAmount = (raw: string) => {
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

/** A positive amount as typed, within the API's `tAmount` limits. */
export const zAmountInput = (empty = "Enter an amount") =>
  z.string().superRefine((raw, ctx) => {
    const paise = inputToAmount(raw);
    if (!(paise > 0)) ctx.addIssue({ code: "custom", message: empty });
    else if (paise > AMOUNT_MAX)
      ctx.addIssue({ code: "custom", message: "That amount is too large" });
  });

/** A date-only `yyyy-MM-dd` value, as the API's `tDate`. */
export const zDateInput = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");

/** An optional note, as the API's `tNote(max)`. */
export const zNoteInput = (max: number) =>
  z.string().max(max, `At most ${max} characters`);

/** A trimmed note as the API takes it: empty → null. */
export const toNote = (raw: string) => raw.trim() || null;

/** An optional amount: empty is fine, anything typed must be positive. */
export const zOptionalAmountInput = z.string().superRefine((raw, ctx) => {
  if (raw === "") return;
  const paise = inputToAmount(raw);
  if (!(paise > 0))
    ctx.addIssue({ code: "custom", message: "Enter an amount above 0" });
  else if (paise > AMOUNT_MAX)
    ctx.addIssue({ code: "custom", message: "That amount is too large" });
});

/** An optional amount as the API takes it: empty → null. */
export const toOptionalAmount = (raw: string) =>
  raw ? inputToAmount(raw) : null;

/** A required name, as the API's `t.String({ minLength: 1, maxLength })`. */
export const zNameInput = (max: number, empty = "Enter a name") =>
  z.string().trim().min(1, empty).max(max, `At most ${max} characters`);

/** An optional date (`""` = none); see `zDateInput`. */
export const zOptionalDateInput = z
  .string()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Pick a date");

/** "To" on or after "from" (both optional). */
export const isRangeOk = (from: string, to: string) =>
  !from || !to || to >= from;
