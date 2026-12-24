import type {
  ChatMessageKind,
  DisputeStatus,
  SelectChatMessage,
  SelectChatRoom,
} from "$/db/schema";
import { attachmentService } from "$/lib/services/attachment-service";
import { avatarService, type Face } from "$/lib/services/avatar-service";
import { onlineSet } from "$/lib/services/chat-presence";
import { amountOf } from "$/lib/utils/money";

import { splitCards } from "./balance";
import { previewOf } from "./messages";
import {
  groupsByIdsQuery,
  lastMessagesQuery,
  latestMessagesQuery,
  messageDateQuery,
  messagesAfterQuery,
  messagesBeforeQuery,
  messagesByIdsQuery,
  roomsOfUserQuery,
  senderNamesQuery,
  unreadCountsQuery,
  usersByIdsQuery,
} from "./queries";
import { keyFor } from "./rooms";

export async function roomsFor(userId: number) {
  const rooms = await roomsOfUserQuery.execute({ userId });
  if (!rooms.length) return [];
  const ids = rooms.map((r) => r.id);

  const [lasts, unread, groups] = await Promise.all([
    lastMessagesQuery.execute({ ids, viewerId: userId }),
    unreadCountsQuery.execute({ ids, viewerId: userId }),
    groupsByIdsQuery.execute({
      ids: rooms.filter((r) => r.groupId).map((r) => r.groupId!),
    }),
  ]);
  const otherIds = [
    ...new Set([
      ...rooms
        .filter((r) => r.kind === "direct")
        .map((r) => (r.userLo === userId ? r.userHi! : r.userLo!)),
      ...lasts.map((l) => l.senderId).filter((x): x is number => !!x),
    ]),
  ];
  const users = otherIds.length
    ? await usersByIdsQuery.execute({ ids: otherIds })
    : [];
  const userById = new Map(users.map((u) => [u.id, u]));
  const faces = await avatarService.faces(otherIds);
  const online = await onlineSet(
    userId,
    rooms
      .filter((r) => r.kind === "direct")
      .map((r) => (r.userLo === userId ? r.userHi! : r.userLo!)),
  );
  type Item = {
    key: string;
    kind: SelectChatRoom["kind"];
    lastMessageAt: Date;
    unread: number;
    last: {
      id: number;
      text: string;
      mine: boolean;
      senderName: string | null;
      kind: ChatMessageKind;
    } | null;
    title: string;
    icon: string | null;
    color: string | null;
    userId: number | null;
    username: string | null;
    avatar: Face | null;
    online: boolean;
  };
  return rooms.flatMap((r): Item[] => {
    const last = lasts.find((l) => l.roomId === r.id) ?? null;
    const sender = last?.senderId ? userById.get(last.senderId) : null;
    const base = {
      key: keyFor(r, userId),
      kind: r.kind,
      lastMessageAt: r.lastMessageAt,
      unread: unread.find((u) => u.roomId === r.id)?.n ?? 0,
      last: last
        ? {
            id: last.id,
            text: previewOf(last, sender?.name ?? null),
            mine: last.senderId === userId,
            senderName: sender?.name ?? null,
            kind: last.kind,
          }
        : null,
    };
    if (r.kind === "group") {
      const g = groups.find((x) => x.id === r.groupId);
      if (!g) return [];
      return [
        {
          ...base,
          title: g.name,
          icon: g.icon,
          color: g.color,
          userId: null,
          username: null,
          avatar: null,
          online: false,
        },
      ];
    }
    const other = userById.get(r.userLo === userId ? r.userHi! : r.userLo!);
    return [
      {
        ...base,
        title: other?.name ?? "Someone",
        icon: null,
        color: null,
        userId: other?.id ?? null,
        username: other?.username ?? null,
        avatar: other ? (faces.get(other.id) ?? null) : null,
        online: !!other && online.has(other.id),
      },
    ];
  });
}

export async function roomMessages(
  roomId: number,
  viewerId: number,
  page: { before?: number; after?: number },
) {
  if (page.after !== undefined)
    return messagesAfterQuery.execute({
      roomId,
      after: page.after,
      viewerId,
    });
  const [ref] =
    page.before !== undefined
      ? await messageDateQuery.execute({ roomId, id: page.before })
      : [];
  const rows = ref
    ? await messagesBeforeQuery.execute({
        roomId,
        viewerId,
        beforeAt: ref.createdAt.toISOString(),
        beforeId: page.before,
      })
    : await latestMessagesQuery.execute({ roomId, viewerId });
  return rows.reverse();
}

export type DisputeView = {
  userId: number;
  name: string;
  status: DisputeStatus;
  reason: string;
  createdAt: Date;
  decidedAt: Date | null;
};

export async function hydrateMessages(
  viewerId: number,
  rows: SelectChatMessage[],
) {
  if (!rows.length) return [];
  const replyIds = [
    ...new Set(rows.map((r) => r.replyToId).filter((x): x is number => !!x)),
  ];
  const quoted = replyIds.length
    ? await messagesByIdsQuery.execute({ ids: replyIds })
    : [];
  const senderIds = [
    ...new Set(
      [...rows, ...quoted]
        .map((r) => r.senderId)
        .filter((x): x is number => !!x),
    ),
  ];
  const splitIds = [
    ...new Set(rows.map((r) => r.splitId).filter((x): x is number => !!x)),
  ];
  const fileIds = rows
    .filter((r) => r.kind === "attachment" && !r.deletedAt)
    .map((r) => r.id);
  const [senders, cards, files] = await Promise.all([
    senderIds.length ? senderNamesQuery.execute({ ids: senderIds }) : [],
    splitCards(viewerId, splitIds),
    attachmentService.byMessage(fileIds),
  ]);
  const nameOf = (id: number | null) =>
    senders.find((s) => s.id === id)?.name ?? null;
  return rows.map((r) => {
    const sender = senders.find((s) => s.id === r.senderId);
    const meta = { ...r.meta };
    if (meta.total !== undefined) meta.total = amountOf(meta.total);
    if (meta.amount !== undefined) meta.amount = amountOf(meta.amount);
    const q = r.replyToId ? quoted.find((x) => x.id === r.replyToId) : null;
    return {
      id: r.id,
      clientId: r.clientId,
      kind: r.kind,
      body: r.deletedAt ? "" : r.body,
      createdAt: r.createdAt,
      deleted: !!r.deletedAt,
      mine: r.senderId === viewerId,
      sender: sender ? { id: sender.id, name: sender.name } : null,
      meta,
      split: r.splitId ? (cards.get(r.splitId) ?? null) : null,
      settlement: r.settlementId
        ? {
            id: r.settlementId,
            status: meta.status ?? ("confirmed" as const),
            canConfirm:
              meta.status === "pending" && meta.to?.userId === viewerId,
          }
        : null,
      attachment: files.get(r.id) ?? null,
      replyTo: q
        ? {
            id: q.id,
            kind: q.kind,
            mine: q.senderId === viewerId,
            senderName: nameOf(q.senderId),
            preview: previewOf(q, nameOf(q.senderId)).slice(0, 200),
          }
        : null,
    };
  });
}

export type ChatMessageView = Awaited<
  ReturnType<typeof hydrateMessages>
>[number];

export async function memberProfiles(ids: number[]) {
  if (!ids.length) return [];
  const [rows, faces] = await Promise.all([
    usersByIdsQuery.execute({ ids }),
    avatarService.faces(ids),
  ]);
  return rows.map((u) => ({ ...u, avatar: faces.get(u.id) ?? null }));
}
