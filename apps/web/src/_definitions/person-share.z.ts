import type { PersonShareInput } from "@/hooks/use-person-shares";

import { zSharePassword, zUpiId } from "./share.z";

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
  password: string;
  removePassword: boolean;
  upiId: string;
  payeeName: string;
  payButton: boolean;
  showOthers: boolean;
};

export const isPersonShareReady = (v: PersonShareFormValues) =>
  zUpiId.safeParse(v.upiId).success &&
  zSharePassword.safeParse(v.password).success;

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
