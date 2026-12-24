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

export const MAX_ATTACHMENTS = 5;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export { isLocalPdf, localPdfName } from "./local-files";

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

// Through the API: the signed storage URL is a redirect that can't carry the token.
export const imageSource = (a: Attachment) => ({
  uri: `${API_URL}/api/attachments/${a.id}/bytes?v=${a.v}`,
  headers: authHeaders(),
  cacheKey: `att-${a.id}-${a.v}`,
});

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

const WHOLE = [0, 0, 1, 0, 1, 1, 0, 1];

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

export async function rotateLocal(uri: string): Promise<string> {
  if (!FtReceipts) return uri;
  const turned = await FtReceipts.cropImage(uri, WHOLE, 1);
  FtReceipts.removeReceiptImage(uri);
  return turned.uri;
}

export type AttachSource = "scan" | "photos" | "files";

export const ATTACH_SOURCES: Record<
  AttachSource,
  { label: string; symbol: SFSymbol }
> = {
  scan: { label: "Scan Document", symbol: "doc.viewfinder" },
  photos: { label: "Photo Library", symbol: "photo.on.rectangle" },
  files: { label: "Choose File", symbol: "folder" },
};

export function attachSources(): AttachSource[] {
  if (!FtReceipts) return [];
  return [
    ...(canScan() && FtReceipts.canScanDocuments() ? (["scan"] as const) : []),
    "photos",
    "files",
  ];
}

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
