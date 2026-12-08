import { Directory, File, Paths } from "expo-file-system";
import { FtReceipts, FtUpload } from "../../../modules/ft-native";
import { removeAndroidPhoto, uploadAndroid } from "../android-photos";
import { APP_HEADERS, ApiError, api, call } from "../api";
import { queryClient } from "../cache";
import { API_URL } from "../config";
import { ANDROID } from "../platform";
import { currentToken } from "../session";
import { realId } from "./store";
import type { Op } from "./types";

/* Sending one queued op to the API (`flush` in outbox.ts runs these). */

/** An edit of a row whose create hasn't gone out yet. */
export class Waiting extends Error {}

/** The chat module hooks in here to put a sent message in its room. */
let chatSent: ((key: string, msg: { id: number }) => void) | undefined;
export const onChatSent = (fn: typeof chatSent) => {
  chatSent = fn;
};

const MONEY = [
  "transactions",
  "events",
  "reports",
  "budgets",
  "accounts",
  "books",
  "categories",
  "people",
  "split-groups",
  "splits",
  // Chat balance strips and bill/payment cards.
  "chat",
  // A transaction's files, once a queued photo is up.
  "attachments",
];
export const refetchMoney = () =>
  Promise.all(
    MONEY.map((k) => queryClient.invalidateQueries({ queryKey: [k] })),
  );

/** Sends one op; returns the server id a create got. */
export async function send(op: Op): Promise<number | null> {
  switch (op.kind) {
    case "txn.create": {
      const row = await call(
        api.transactions.post({ ...op.body, clientId: op.opId }),
      );
      return row?.id ?? null;
    }
    case "txn.update": {
      const id = realId(op.id);
      if (!id) throw new Waiting();
      await call(
        api.transactions({ id }).patch({
          ...op.body,
          ...(op.force ? {} : { baseUpdatedAt: op.base }),
          editedAt: op.at,
        }),
      );
      return null;
    }
    case "txn.delete": {
      const id = realId(op.id);
      if (!id) throw new Waiting();
      await call(api.transactions({ id }).delete()).catch((e) => {
        // Already gone is what we wanted.
        if (!(e instanceof ApiError && e.status === 404)) throw e;
      });
      return null;
    }
    case "split.create": {
      const { fromTransactionId, ...body } = op.body;
      const from = fromTransactionId ? realId(fromTransactionId) : undefined;
      if (fromTransactionId && !from) throw new Waiting();
      const row = await call(
        api.splits.post({
          ...body,
          ...(from ? { fromTransactionId: from } : {}),
          clientId: op.opId,
        }),
      );
      return row?.id ?? null;
    }
    case "settlement.create": {
      const row = await call(
        api.settlements.post({ ...op.body, clientId: op.opId }),
      );
      return row?.id ?? null;
    }
    case "attach.add": {
      const id = realId(op.txnId);
      if (!id) throw new Waiting();
      await upload(id, op);
      if (ANDROID) removeAndroidPhoto(op.uri);
      else FtReceipts?.removeReceiptImage(op.uri);
      return null;
    }
    case "chat.send": {
      const msg = await call(
        api.chat.rooms({ key: op.key }).messages.post({
          body: op.body,
          clientId: op.opId,
          ...(op.replyToId && op.replyToId > 0
            ? { replyToId: op.replyToId }
            : {}),
        }),
      );
      chatSent?.(op.key, msg);
      return msg.id;
    }
  }
}

/** Multipart upload, done natively from the file on disk (React Native's
 * fetch here can't send `{ uri }` file parts). */
/** Same arguments as FtUpload.uploadFile. The server keeps the file part's
 * own name, which here is the file's on disk: a PDF (stored as
 * `<uuid>--<name>.pdf`) goes up from a copy under its real name. */
const uploadAndroidFile = async (
  url: string,
  headers: Record<string, string>,
  fields: Record<string, string>,
  uri: string,
  name: string,
  type: string,
) => {
  if (type !== "application/pdf")
    return uploadAndroid(url, headers, fields, uri, type);
  const dir = new Directory(Paths.cache, `upload-${Date.now()}`);
  dir.create({ intermediates: true });
  try {
    const named = new File(dir, name);
    new File(uri).copy(named);
    return await uploadAndroid(url, headers, fields, named.uri, type);
  } finally {
    try {
      dir.delete();
    } catch {}
  }
};

async function upload(
  transactionId: number,
  op: { uri: string; name: string; type: string },
) {
  if (!FtUpload && !ANDROID)
    throw new ApiError("Attachments need the phone app", 400);
  const token = currentToken();
  let res: { status: number; body: string };
  try {
    res = await (ANDROID ? uploadAndroidFile : FtUpload!.uploadFile)(
      `${API_URL}/api/attachments`,
      {
        ...APP_HEADERS,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      { transactionId: String(transactionId) },
      op.uri,
      op.name,
      op.type,
    );
  } catch {
    throw new ApiError("You're offline. This needs a connection.", 0);
  }
  if (res.status >= 200 && res.status < 300) return;
  // The transaction is gone: nothing to attach to, drop the photo.
  if (res.status === 404) {
    if (ANDROID) removeAndroidPhoto(op.uri);
    else FtReceipts?.removeReceiptImage(op.uri);
    return;
  }
  let message = `Upload failed (${res.status})`;
  try {
    message = (JSON.parse(res.body) as { message?: string }).message ?? message;
  } catch {}
  throw new ApiError(message, res.status);
}
