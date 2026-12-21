import type { PersonShareInput } from "@/hooks/use-person-shares";

import { zSharePassword, zUpiId } from "./share.z";

// Mirrors apps/api/src/lib/validations/person-share-validations.ts, which
// reuses the book link's password and UPI rules (so do we).

export {
  zPayeeName,
  zShareDate as zPersonShareDate,
  zShareMessage,
  zSharePassword,
  zUpiId,
} from "./share.z";

export type PersonShareFormValues = {
  message: string;
  expiresOn: string;
  /** "" = keep the current one (or none). */
  password: string;
  removePassword: boolean;
  upiId: string;
  payeeName: string;
  /** Not editable here; kept so saving doesn't change it. */
  payButton: boolean;
  showOthers: boolean;
};

export const isPersonShareReady = (v: PersonShareFormValues) =>
  zUpiId.safeParse(v.upiId).success &&
  zSharePassword.safeParse(v.password).success;

/** Today's request body: a typed password sets it, "remove" clears it,
 * otherwise it's left out (kept). */
export const toPersonSharePayload = (
  v: PersonShareFormValues,
): PersonShareInput => ({
  message: v.message.trim() || null,
  expiresOn: v.expiresOn || null,
  upiId: v.upiId.trim() || null,
  payeeName: v.payeeName.trim() || null,
  payButton: v.payButton ? "shown" : "hidden",
  participants: v.showOthers ? "shown" : "hidden",
  ...(v.password
    ? { password: v.password }
    : v.removePassword
      ? { password: null }
      : {}),
});
