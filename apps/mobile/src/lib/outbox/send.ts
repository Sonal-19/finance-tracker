import { FtReceipts, FtUpload } from "../../../modules/ft-native";
import { api, ApiError, APP_HEADERS, call } from "../api";
import { queryClient } from "../cache";
import { API_URL } from "../config";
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
  "settlements",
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
      FtReceipts?.removeReceiptImage(op.uri);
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
    case "chat.file": {
      const msg = JSON.parse(
        await uploadTo(
          `/api/chat/rooms/${op.key}/attachments`,
          {
            clientId: op.opId,
            ...(op.replyToId && op.replyToId > 0
              ? { replyToId: String(op.replyToId) }
              : {}),
          },
          op,
        ),
      ).data as { id: number };
      FtReceipts?.removeReceiptImage(op.uri);
      chatSent?.(op.key, msg);
      return msg.id;
    }
  }
}

/** Multipart upload, done natively from the file on disk (React Native's
 * fetch can't send `{ uri }` file parts). The file part is named `op.name`,
 * which the server keeps (a PDF stored as `<uuid>--<name>.pdf` goes up
 * under its real name). */
async function upload(
  targetId: number,
  op: {
    uri: string;
    name: string;
    type: string;
    settlement?: true;
    owner?: "split" | "recurring";
  },
) {
  const field = op.settlement
    ? "settlementId"
    : op.owner === "split"
      ? "splitId"
      : op.owner === "recurring"
        ? "recurringId"
        : "transactionId";
  try {
    await uploadTo("/api/attachments", { [field]: String(targetId) }, op);
  } catch (e) {
    // The transaction (payment, bill or rule) is gone: nothing to attach to, drop the photo.
    if (!(e instanceof ApiError && e.status === 404)) throw e;
    FtReceipts?.removeReceiptImage(op.uri);
  }
}

/** Posts the file with these form fields; the response body on success. */
async function uploadTo(
  path: string,
  fields: Record<string, string>,
  op: { uri: string; name: string; type: string },
) {
  if (!FtUpload) throw new ApiError("Attachments need the phone app", 400);
  const token = currentToken();
  let res: { status: number; body: string };
  try {
    res = await FtUpload.uploadFile(
      `${API_URL}${path}`,
      {
        ...APP_HEADERS,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      fields,
      op.uri,
      op.name,
      op.type,
    );
  } catch {
    throw new ApiError("You're offline. This needs a connection.", 0);
  }
  if (res.status >= 200 && res.status < 300) return res.body;
  let message = `Upload failed (${res.status})`;
  try {
    message = (JSON.parse(res.body) as { message?: string }).message ?? message;
  } catch {}
  throw new ApiError(message, res.status);
}
