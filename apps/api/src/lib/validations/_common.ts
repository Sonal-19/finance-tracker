import { t } from "elysia";

export const tId = t.Numeric();
export const IdParams = t.Object({ id: tId });
export const tColor = t.String({ pattern: "^#[0-9a-fA-F]{6}$" });
export const tIcon = t.String({ pattern: "^[a-z0-9-]{1,40}$" });
/** Date-only `yyyy-MM-dd` (Asia/Kolkata). */
export const tDate = t.String({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" });
export const tMonth = t.String({ pattern: "^\\d{4}-\\d{2}$" });
/** Paise; ₹1,000 crore cap. */
export const tAmount = t.Integer({
  exclusiveMinimum: 0,
  maximum: 100_000_000_000,
});
export const tNote = (maxLength: number) =>
  t.Optional(t.Nullable(t.String({ maxLength })));
