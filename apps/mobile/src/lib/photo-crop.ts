import { router } from "expo-router";

import { FtReceipts } from "../../modules/ft-native";
import type { Attachment, AttachOwner } from "./attachments";

/**
 * Opens the crop screen (`app/crop.tsx`, the scan screen's editor and
 * animation) for an attachment photo.
 *
 * - `cropLocalPhoto`: a photo on the device not uploaded yet (add sheet);
 *   resolves with the cropped copy's uri (a new file; the caller drops the
 *   old one), or null when cancelled.
 * - `cropSavedPhoto`: a stored attachment; the screen downloads it, crops
 *   it and replaces it on the server (`PUT /api/attachments/:id/file`);
 *   resolves true once replaced.
 *
 * Requests live in memory only: the screen is modal and short-lived.
 */
type Request =
  | {
      kind: "local";
      uri: string;
      /** 1:1, moved and scaled (avatars) instead of four free corners. */
      square?: boolean;
      resolve: (uri: string | null) => void;
    }
  | {
      kind: "saved";
      txnId: number;
      owner?: AttachOwner;
      attachment: Attachment;
      resolve: (done: boolean) => void;
    };

const requests = new Map<string, Request>();
let seq = 0;

/** The crop editor runs on `modules/ft-native` (both phones). */
export const canCrop = !!FtReceipts;

export const cropRequest = (key: string) => requests.get(key);

/** Settles a request once (the screen calls it on save, cancel or close). */
export function settleCrop(key: string, result: string | boolean | null) {
  const r = requests.get(key);
  if (!r) return;
  requests.delete(key);
  if (r.kind === "local") r.resolve(typeof result === "string" ? result : null);
  else r.resolve(result === true);
}

export function cropLocalPhoto(uri: string, opts?: { square?: boolean }) {
  return new Promise<string | null>((resolve) => {
    const key = String(++seq);
    requests.set(key, { kind: "local", uri, square: opts?.square, resolve });
    router.push({ pathname: "/crop", params: { key } });
  });
}

export function cropSavedPhoto(
  txnId: number,
  attachment: Attachment,
  owner?: AttachOwner,
) {
  return new Promise<boolean>((resolve) => {
    const key = String(++seq);
    requests.set(key, { kind: "saved", txnId, owner, attachment, resolve });
    router.push({ pathname: "/crop", params: { key } });
  });
}
