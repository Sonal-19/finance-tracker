import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, call } from "@/lib/api";
import { onError } from "@/lib/mutation-feedback";
import { qk } from "@/lib/query-keys";

export const MAX_ATTACHMENTS = 5;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
/** What the file picker offers. Leaving HEIC out makes iPhones hand over a JPEG. */
export const ATTACHMENT_ACCEPT =
  "image/jpeg,image/png,image/webp,application/pdf";

/** `v` changes when the file is replaced (a crop), so the image reloads. */
export const attachmentUrl = (id: number, v?: string) =>
  `/api/attachments/${id}/file${v ? `?v=${v}` : ""}`;

/** A saved image as a File, read through the API (same origin) so it can be
 * drawn on a canvas and cropped. */
export async function attachmentFile(a: { id: number; fileName: string }) {
  const res = await fetch(`/api/attachments/${a.id}/bytes`, {
    credentials: "include",
  }).catch(() => null);
  if (!res?.ok)
    throw new Error(
      res
        ? "Couldn't open that image"
        : "You're offline. This needs a connection.",
    );
  const blob = await res.blob();
  return new File([blob], a.fileName, { type: blob.type });
}

export const useAttachments = (transactionId?: number) =>
  useQuery({
    queryKey: qk.attachments.of(transactionId),
    queryFn: () =>
      call(
        api.attachments.get({
          query: { transactionId: transactionId as number },
        }),
      ),
    enabled: !!transactionId,
  });
export type Attachment = NonNullable<
  ReturnType<typeof useAttachments>["data"]
>[number];

/** Uploads one after another; resolves to the names that failed. */
export async function uploadAttachments(transactionId: number, files: File[]) {
  const failed: string[] = [];
  for (const file of files) {
    try {
      if (file.size > MAX_ATTACHMENT_BYTES)
        throw new Error("Files can be up to 10 MB");
      await call(api.attachments.post({ transactionId, file }));
    } catch (e) {
      failed.push(file.name);
      toast.error(`${file.name}: ${(e as Error).message}`);
    }
  }
  return failed;
}

function useInvalidateAttachments() {
  const qc = useQueryClient();
  return (transactionId: number) =>
    Promise.all([
      qc.invalidateQueries({ queryKey: qk.attachments.of(transactionId) }),
      // The list shows a paperclip for entries with files.
      qc.invalidateQueries({ queryKey: qk.transactions.all }),
    ]);
}

export function useUploadAttachments(transactionId?: number) {
  const invalidate = useInvalidateAttachments();
  return useMutation({
    mutationFn: (files: File[]) =>
      uploadAttachments(transactionId as number, files),
    onSettled: () => transactionId && invalidate(transactionId),
  });
}

export function useDeleteAttachment(transactionId?: number) {
  const invalidate = useInvalidateAttachments();
  return useMutation({
    mutationFn: (id: number) => call(api.attachments({ id }).delete()),
    onSuccess: () => transactionId && invalidate(transactionId),
    onError,
  });
}

/** Swaps a saved image for an edited copy (a crop); the server re-encodes it
 * and replaces the stored file. */
export function useReplaceAttachment(transactionId?: number) {
  const invalidate = useInvalidateAttachments();
  return useMutation({
    mutationFn: ({ id, file }: { id: number; file: File }) => {
      if (file.size > MAX_ATTACHMENT_BYTES)
        throw new Error("Files can be up to 10 MB");
      return call(api.attachments({ id }).file.put({ file }));
    },
    onSuccess: () => {
      toast.success("Image updated");
      return transactionId && invalidate(transactionId);
    },
    onError,
  });
}
