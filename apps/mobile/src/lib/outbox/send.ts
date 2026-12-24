import { FtReceipts, FtUpload } from "../../../modules/ft-native";
import { api, ApiError, APP_HEADERS, call } from "../api";
import { queryClient } from "../cache";
import { API_URL } from "../config";
import { currentToken } from "../session";
import { realId } from "./store";
import type { Op } from "./types";

export class Waiting extends Error {}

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
  "chat",
  "attachments",
];
export const refetchMoney = () =>
  Promise.all(
    MONEY.map((k) => queryClient.invalidateQueries({ queryKey: [k] })),
  );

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
    if (!(e instanceof ApiError && e.status === 404)) throw e;
    FtReceipts?.removeReceiptImage(op.uri);
  }
}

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
