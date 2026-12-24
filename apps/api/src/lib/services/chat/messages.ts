import { db } from "$/db";
import {
  type ChatMessageKind,
  chatMessagesTable,
  type ChatMeta,
  type SelectChatMessage,
  type SelectChatRoom,
} from "$/db/schema";
import { type ChatEvent, chatHub } from "$/lib/services/chat-hub";
import { markDelivered } from "$/lib/services/chat-presence";
import { pushService } from "$/lib/services/push-service";
import { changeLines } from "$/lib/utils/bill-changes";
import { formatAmount } from "$/lib/utils/money";

import {
  bumpRoomQuery,
  groupNameQuery,
  markReadQuery,
  messageByClientIdQuery,
  readUpToQuery,
  userNameQuery,
} from "./queries";
import { keyFor, roomMembers } from "./rooms";

export async function broadcast(
  room: SelectChatRoom,
  event: { t: "refresh" } | { t: "new"; id: number; from?: number | null },
  members?: number[],
) {
  for (const m of members ?? (await roomMembers(room)))
    chatHub.send(m, { ...event, key: keyFor(room, m) } as ChatEvent);
}

export function previewOf(
  m: Pick<SelectChatMessage, "kind" | "body" | "meta" | "deletedAt">,
  senderName: string | null,
) {
  const meta = m.meta;
  if (m.deletedAt) return "Message deleted";
  switch (m.kind) {
    case "text":
      return m.body;
    case "attachment":
      return meta.file?.type.startsWith("image/")
        ? "Photo"
        : `File: ${meta.file?.name ?? "attachment"}`;
    case "split": {
      const who = senderName ?? "Someone";
      const [first, ...more] = changeLines(meta.changes ?? [], {
        meId: null,
        amount: formatAmount,
        day: (d) => d.split("-").reverse().join("/"),
      });
      if (first)
        return `${who} changed "${meta.description}" · ${first.label}: ${first.from ?? "none"} → ${first.to ?? "none"}${more.length ? ` and ${more.length} more` : ""}`;
      const verb =
        meta.action === "deleted"
          ? "deleted"
          : meta.action === "updated"
            ? "updated"
            : "added";
      return `${who} ${verb} "${meta.description}" · ${formatAmount(meta.total)}`;
    }
    case "settlement":
      return meta.status === "pending"
        ? `${meta.from?.name} says they paid ${meta.to?.name} ${formatAmount(meta.amount)} · waiting for confirmation`
        : `${meta.from?.name} paid ${meta.to?.name} ${formatAmount(meta.amount)}${meta.status === "rejected" ? " · not received" : ""}`;
    case "dispute":
      return meta.step === "opened"
        ? `${senderName} disputed "${meta.description}"`
        : meta.step === "resolved"
          ? `Dispute on "${meta.description}" resolved`
          : `${senderName} withdrew the dispute on "${meta.description}"`;
    default:
      return m.body;
  }
}

export async function postMessage(
  room: SelectChatRoom,
  values: {
    senderId: number | null;
    kind: ChatMessageKind;
    body?: string;
    splitId?: number | null;
    settlementId?: number | null;
    meta?: ChatMeta;
    clientId?: string | null;
    replyToId?: number | null;
  },
  saved?: (row: SelectChatMessage) => Promise<unknown>,
) {
  const [row] = await db
    .insert(chatMessagesTable)
    .values({ roomId: room.id, ...values, meta: values.meta ?? {} })
    .onConflictDoNothing()
    .returning();
  if (!row) {
    const [again] = await messageByClientIdQuery.execute({
      senderId: values.senderId,
      clientId: values.clientId,
    });
    return again!;
  }
  if (saved) await saved(row);
  await bumpRoomQuery.execute({ id: room.id, at: row.createdAt });
  if (values.senderId)
    await markRead(room.id, values.senderId, row.id).catch(() => {});

  const members = await roomMembers(room);
  const live = members.filter(
    (m) => m !== values.senderId && chatHub.online(m),
  );
  await Promise.all(
    live.map((m) => markDelivered(m, [{ roomId: room.id, id: row.id }])),
  ).catch(() => {});
  if (values.senderId) chatHub.stopTyping(values.senderId, room.id);
  await broadcast(
    room,
    { t: "new", id: row.id, from: values.senderId },
    members,
  );
  void pushOffline(room, row, members).catch((e) =>
    console.error("[Chat] push failed", e),
  );
  return row;
}

async function pushOffline(
  room: SelectChatRoom,
  row: SelectChatMessage,
  members: number[],
) {
  const away = members.filter((m) => m !== row.senderId && !chatHub.online(m));
  if (!away.length) return;
  const [[sender], [group]] = await Promise.all([
    row.senderId ? userNameQuery.execute({ id: row.senderId }) : [],
    room.kind === "group" ? groupNameQuery.execute({ id: room.groupId! }) : [],
  ]);
  const text = previewOf(row, sender?.name ?? null).slice(0, 180);
  for (const m of away) {
    const key = keyFor(room, m);
    await pushService.sendToUser(m, [
      {
        title: group ? group.name : (sender?.name ?? "Split & share"),
        body:
          group && (row.kind === "text" || row.kind === "attachment")
            ? `${sender?.name}: ${text}`
            : text,
        tag: `chat:${key}`,
        url: `/chat/${key}`,
        channel: "chat",
      },
    ]);
  }
}

export async function markRead(roomId: number, userId: number, id: number) {
  const [row] = await readUpToQuery.execute({ roomId, id });
  const upTo = Math.max(id, Number(row?.upTo ?? 0));
  await markReadQuery.execute({ roomId, userId, upTo });
}
