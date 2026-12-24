import { z } from "zod";

export function firstError(errors: readonly unknown[]): string | null {
  const e = errors[0];
  if (!e) return null;
  if (typeof e === "string") return e;
  return (e as { message?: string }).message ?? String(e);
}

export const zEmail = z
  .string()
  .trim()
  .min(1, "Enter your email")
  .max(254, "That email is too long")
  .pipe(z.email("Enter a valid email"));

export const zNewPassword = z
  .string()
  .min(8, "At least 8 characters")
  .max(128, "At most 128 characters");

export const zOtp = z.string().regex(/^\d{6}$/, "Enter the 6-digit code");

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

export const AMOUNT_MAX = 100_000_000_000;

export const inputToAmount = (raw: string) => {
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

export const zAmountInput = (empty = "Enter an amount") =>
  z.string().superRefine((raw, ctx) => {
    const paise = inputToAmount(raw);
    if (!(paise > 0)) ctx.addIssue({ code: "custom", message: empty });
    else if (paise > AMOUNT_MAX)
      ctx.addIssue({ code: "custom", message: "That amount is too large" });
  });

export const zDateInput = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");

export const zNoteInput = (max: number) =>
  z.string().max(max, `At most ${max} characters`);

export const toNote = (raw: string) => raw.trim() || null;

export const zOptionalAmountInput = z.string().superRefine((raw, ctx) => {
  if (raw === "") return;
  const paise = inputToAmount(raw);
  if (!(paise > 0))
    ctx.addIssue({ code: "custom", message: "Enter an amount above 0" });
  else if (paise > AMOUNT_MAX)
    ctx.addIssue({ code: "custom", message: "That amount is too large" });
});

export const toOptionalAmount = (raw: string) =>
  raw ? inputToAmount(raw) : null;

export const zNameInput = (max: number, empty = "Enter a name") =>
  z.string().trim().min(1, empty).max(max, `At most ${max} characters`);

export const zOptionalDateInput = z
  .string()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Pick a date");

export const isRangeOk = (from: string, to: string) =>
  !from || !to || to >= from;
