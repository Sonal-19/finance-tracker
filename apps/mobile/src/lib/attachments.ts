import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { File, Paths, UploadType } from "expo-file-system";
import type { SFSymbol } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { useMemo } from "react";
import { Alert } from "react-native";

import { showActionSheet } from "@/lib/action-sheet";

import { FtReceipts, type ReceiptImage } from "../../modules/ft-native";
import { api, APP_HEADERS, call } from "./api";
import { API_URL } from "./config";
import { haptic } from "./haptics";
import { isLocalPdf } from "./local-files";
import { useOutbox } from "./outbox";
import { canScan } from "./receipt";
import { currentToken, isGuest } from "./session";

/**
 * Bills and receipts kept with a transaction (`/api/attachments`). Up to 5
 * per transaction; photos are re-encoded to WebP by the server. Adding goes
 * through the outbox (`queueAttachment`), so it works offline too.
 */

export const MAX_ATTACHMENTS = 5;
/** The API's per-file limit (attachment-service.ts `MAX_ATTACHMENT_BYTES`);
 * photos are shrunk before upload, so it only ever stops a PDF. */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export { isLocalPdf, localPdfName } from "./local-files";

/** What files belong to: a transaction (the default), a bill or a
 * recurring rule. Settlement screenshots and chat files go their own ways. */
export type AttachOwner = "transaction" | "split" | "recurring";

const ownerQuery = (id: number, owner: AttachOwner) =>
  owner === "split"
    ? { splitId: id }
    : owner === "recurring"
      ? { recurringId: id }
      : { transactionId: id };

const fetchList = (id: number, owner: AttachOwner = "transaction") =>
  call(api.attachments.get({ query: ownerQuery(id, owner) }));
export type Attachment = Awaited<ReturnType<typeof fetchList>>[number];

/** Transactions keep their old key (`["attachments", id]`). */
export const attachmentsKey = (
  id: number,
  owner: AttachOwner = "transaction",
) =>
  owner === "transaction" ? ["attachments", id] : ["attachments", owner, id];

export const useAttachments = (
  id: number,
  owner: AttachOwner = "transaction",
) =>
  useQuery({
    queryKey: attachmentsKey(id, owner),
    queryFn: () => fetchList(id, owner),
    enabled: id > 0 && !isGuest(),
  });

/** Photos still waiting to upload for this transaction (local files).
 * Selects the ops and filters outside the store: a selector that builds a
 * new array every time makes zustand re-render forever. */
export function usePendingAttachments(
  txnId: number,
  owner: AttachOwner = "transaction",
) {
  const ops = useOutbox((s) => s.ops);
  return useMemo(
    () =>
      ops.flatMap((o) =>
        o.kind === "attach.add" &&
        !o.settlement &&
        (o.owner ?? "transaction") === owner &&
        o.txnId === txnId
          ? [{ opId: o.opId, uri: o.uri, status: o.status }]
          : [],
      ),
    [ops, txnId, owner],
  );
}

export const isImage = (a: { contentType: string }) =>
  a.contentType.startsWith("image/");

export const authHeaders = () => {
  const token = currentToken();
  return {
    ...APP_HEADERS,
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
};

/** An expo-image source for a stored photo (through the API: the signed
 * storage URL is a redirect that can't carry the token). `v` changes when
 * the file is replaced, so the cache never shows an old one. */
export const imageSource = (a: Attachment) => ({
  uri: `${API_URL}/api/attachments/${a.id}/bytes?v=${a.v}`,
  headers: authHeaders(),
  cacheKey: `att-${a.id}-${a.v}`,
});

/** Opens a PDF (or any file) in the system viewer from a signed link. */
export async function openFile(a: Attachment) {
  try {
    const { url } = await call(api.attachments({ id: a.id }).url.get());
    if (!url) throw new Error("This file can only be opened on the web.");
    await WebBrowser.openBrowserAsync(url, {
      presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
    });
  } catch (e) {
    Alert.alert("Couldn't open the file", (e as Error).message);
  }
}

export function useDeleteAttachment(
  txnId: number,
  owner: AttachOwner = "transaction",
) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (id: number) => call(api.attachments({ id }).delete()),
    onSuccess: () => {
      haptic("success");
      void qc.invalidateQueries({ queryKey: attachmentsKey(txnId, owner) });
      void qc.invalidateQueries({ queryKey: ["transactions"] });
    },
    onError: (e: Error) => {
      haptic("error");
      Alert.alert("Couldn't remove the file", e.message);
    },
  });
  return (id: number, after?: () => void) => {
    haptic("warning");
    Alert.alert("Remove this file?", "It's deleted for good.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => m.mutate(id, { onSuccess: () => after?.() }),
      },
    ]);
  };
}

/** The whole photo, as corners for `cropImage` (nothing cut off). */
const WHOLE = [0, 0, 1, 0, 1, 1, 0, 1];

/**
 * Turns a saved photo upright: Vision reads the text at each quarter turn
 * and the photo is turned the way the words read (a bill shot sideways).
 * Returns the upright copy (the original is dropped) or the same uri.
 */
export async function autoUpright(uri: string): Promise<string> {
  if (!FtReceipts) return uri;
  try {
    const turns = await FtReceipts.uprightTurns(uri);
    if (!turns) return uri;
    const turned = await FtReceipts.cropImage(uri, WHOLE, turns);
    FtReceipts.removeReceiptImage(uri);
    return turned.uri;
  } catch {
    return uri;
  }
}

/** A quarter turn clockwise, by hand. */
export async function rotateLocal(uri: string): Promise<string> {
  if (!FtReceipts) return uri;
  const turned = await FtReceipts.cropImage(uri, WHOLE, 1);
  FtReceipts.removeReceiptImage(uri);
  return turned.uri;
}

/** Where a bill can come from, in menu order. */
export type AttachSource = "scan" | "photos" | "files";

export const ATTACH_SOURCES: Record<
  AttachSource,
  { label: string; symbol: SFSymbol }
> = {
  scan: { label: "Scan Document", symbol: "doc.viewfinder" },
  photos: { label: "Photo Library", symbol: "photo.on.rectangle" },
  files: { label: "Choose File", symbol: "folder" },
};

/** The sources this phone offers (no document camera in the Simulator). */
export function attachSources(): AttachSource[] {
  if (!FtReceipts) return [];
  return [
    ...(canScan() && FtReceipts.canScanDocuments() ? (["scan"] as const) : []),
    "photos",
    "files",
  ];
}

/**
 * Opens one source and returns the file saved on the device (a photo
 * already upright, or a PDF from Files); null when cancelled. `upright:
 * false` keeps a photo as taken (a chat photo isn't a bill to read).
 */
export async function attachFrom(
  source: AttachSource,
  { upright = true }: { upright?: boolean } = {},
): Promise<string | null> {
  if (!FtReceipts) {
    Alert.alert("Attachments need the phone app");
    return null;
  }
  try {
    const file =
      source === "scan"
        ? await FtReceipts.scanDocument()
        : source === "photos"
          ? await FtReceipts.pickPhoto()
          : await FtReceipts.pickFile();
    if (!file) return null;
    return isLocalPdf(file.uri) || !upright
      ? file.uri
      : await autoUpright(file.uri);
  } catch (e) {
    Alert.alert("Couldn't add the file", (e as Error).message);
    return null;
  }
}

/** Every source in one action sheet (for a plain button); null when cancelled. */
export function pickAttachment(): Promise<string | null> {
  const sources = attachSources();
  const options = [...sources.map((s) => ATTACH_SOURCES[s].label), "Cancel"];
  return new Promise((resolve) => {
    haptic("tap");
    showActionSheet(
      {
        title: "Attach a bill or receipt",
        options,
        cancelButtonIndex: options.length - 1,
      },
      (i) => {
        const source = sources[i];
        if (!source) return resolve(null);
        void attachFrom(source).then(resolve);
      },
    );
  });
}

/**
 * A saved photo as a JPEG on the device, for the crop editor: downloaded
 * with the Bearer token, then redrawn under Documents/receipts (so
 * `cropImage` and `removeReceiptImage` work on it like on a picked photo).
 */
export async function downloadForCrop(a: Attachment): Promise<ReceiptImage> {
  if (!FtReceipts) throw new Error("Cropping needs the phone app");
  const tmp = new File(Paths.cache, `att-${a.id}-${a.v}`);
  try {
    const file = await File.downloadFileAsync(
      `${API_URL}/api/attachments/${a.id}/bytes?v=${a.v}`,
      tmp,
      { headers: authHeaders(), idempotent: true },
    );
    return await FtReceipts.prepareImage(file.uri);
  } catch (e) {
    const offline = /network|offline|internet/i.test((e as Error).message);
    throw new Error(
      offline
        ? "You're offline. This needs a connection."
        : "Couldn't load the photo",
    );
  } finally {
    try {
      if (tmp.exists) tmp.delete();
    } catch {}
  }
}

/** Swaps a saved photo for an edited copy (`PUT /api/attachments/:id/file`).
 * Sent natively from the file on disk: React Native's fetch here can't send
 * `{ uri }` file parts, and `FtUpload.uploadFile` only POSTs. */
export async function replaceAttachment(id: number, uri: string) {
  let res: { status: number; body: string };
  try {
    res = await new File(uri).upload(`${API_URL}/api/attachments/${id}/file`, {
      httpMethod: "PUT",
      uploadType: UploadType.MULTIPART,
      fieldName: "file",
      mimeType: "image/jpeg",
      headers: authHeaders(),
      sessionType: "foreground",
    });
  } catch {
    throw new Error("You're offline. This needs a connection.");
  }
  if (res.status >= 200 && res.status < 300) return;
  let message = `Couldn't save the crop (${res.status})`;
  try {
    message = (JSON.parse(res.body) as { message?: string }).message ?? message;
  } catch {}
  throw new Error(message);
}
