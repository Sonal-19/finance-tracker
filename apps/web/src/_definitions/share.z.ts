import { z } from "zod";

import type { ShareInput } from "@/hooks/use-shares";

import { isRangeOk, zOptionalDateInput } from "./form-fields.z";

// Mirrors apps/api/src/lib/validations/share-validations.ts.

/** `name@bank`, as the API's `UPI_ID_PATTERN`. */
const UPI_ID = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;

export type ShareFormValues = {
  title: string;
  message: string;
  fromDate: string;
  toDate: string;
  expiresOn: string;
  /** "" = keep the current one (or none). */
  password: string;
  removePassword: boolean;
  upiId: string;
  payeeName: string;
  showFiles: boolean;
  /** Not editable here; kept so saving doesn't change it. */
  payButton: boolean;
};

export const zShareTitle = z.string().max(80, "At most 80 characters");
export const zShareMessage = z.string().max(300, "At most 300 characters");
export const zShareDate = zOptionalDateInput;
export const BAD_PERIOD = "The end date is before the start date.";
export const zSharePassword = z
  .string()
  .refine((v) => !v || v.length >= 4, "At least 4 characters.")
  .refine((v) => v.length <= 64, "At most 64 characters.");
export const zUpiId = z
  .string()
  .refine(
    (v) => !v.trim() || UPI_ID.test(v.trim()),
    "That doesn't look like a UPI ID (name@bank).",
  );
export const zPayeeName = z.string().max(60, "At most 60 characters");

export const isShareReady = (v: ShareFormValues) =>
  zUpiId.safeParse(v.upiId).success &&
  zSharePassword.safeParse(v.password).success &&
  isRangeOk(v.fromDate, v.toDate);

/** Today's request body: a typed password sets it, "remove" clears it,
 * otherwise it's left out (kept). */
export const toSharePayload = (v: ShareFormValues): ShareInput => ({
  title: v.title.trim() || null,
  message: v.message.trim() || null,
  fromDate: v.fromDate || null,
  toDate: v.toDate || null,
  expiresOn: v.expiresOn || null,
  upiId: v.upiId.trim() || null,
  payeeName: v.payeeName.trim() || null,
  attachments: v.showFiles ? "shown" : "hidden",
  payButton: v.payButton ? "shown" : "hidden",
  ...(v.password
    ? { password: v.password }
    : v.removePassword
      ? { password: null }
      : {}),
});
