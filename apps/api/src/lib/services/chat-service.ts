import { db } from "$/db";
import { peopleTable, type SelectChatRoom } from "$/db/schema";
import { AppError } from "$/lib/errors";
import type {
  MessagesQuery,
  SendAttachment,
  SendMessage,
} from "$/lib/validations/chat-validations";

import { attachmentService } from "./attachment-service";
import { chatHub } from "./chat-hub";
import {
  announceOnline,
  markDelivered,
  presenceOf,
  receipts,
  touchPresence,
  unreadSummary,
} from "./chat-presence";
import { roomBalance } from "./chat/balance";
import { markRead, postMessage } from "./chat/messages";
import { openRoom } from "./chat/open";
import {
  deleteForEveryoneQuery,
  hideQuery,
  inRoomQuery,
  linkedPersonQuery,
  messageByClientIdQuery,
  messageRoomQuery,
  PAGE,
  roomQuery,
  unhideQuery,
  userNameQuery,
} from "./chat/queries";
import { keyFor, refreshRoom, roomMembers } from "./chat/rooms";
import {
  hydrateMessages,
  memberProfiles,
  roomMessages,
  roomsFor,
} from "./chat/views";
import { rateLimitService } from "./rate-limit-service";

export { PAGE };

const NOT_FOUND = "Chat not found";

const MESSAGE_NOT_FOUND = "Message not found";

class ChatService {
  async #open(userId: number, key: string) {
    const opened = await openRoom(userId, key);
    if (!opened) throw new AppError(404, NOT_FOUND);
    return opened;
  }

  async #memberRoomOf(userId: number, id: number) {
    const [row] = await messageRoomQuery.execute({ id });
    if (!row || !(await roomMembers(row.room)).includes(userId))
      throw new AppError(404, MESSAGE_NOT_FOUND);
    return row.room;
  }

  rooms(userId: number) {
    return roomsFor(userId);
  }

  async unread(userId: number) {
    const wasHere = chatHub.present(userId);
    touchPresence(userId);
    void announceOnline(userId, wasHere).catch(() => {});
    const rooms = await unreadSummary(userId);
    if (rooms.length) {
      const moved = await markDelivered(
        userId,
        rooms.map((r) => ({ roomId: r.room.id, id: r.maxId })),
      );
      for (const r of rooms)
        if (moved.includes(r.room.id))
          for (const m of await roomMembers(r.room))
            if (m !== userId)
              chatHub.send(m, { t: "refresh", key: keyFor(r.room, m) });
    }
    return {
      total: rooms.reduce((a, r) => a + r.n, 0),
      rooms: rooms.length,
      key: rooms[0] ? keyFor(rooms[0].room, userId) : null,
    };
  }

  async presence(userId: number, key: string) {
    const { memberIds } = await this.#open(userId, key);
    return presenceOf(userId, memberIds);
  }

  async room(userId: number, key: string) {
    const { room, memberIds, group } = await this.#open(userId, key);
    const [rows, balance, members, ticks] = await Promise.all([
      roomMessages(room.id, userId, {}),
      roomBalance(userId, room, group),
      memberProfiles(memberIds),
      receipts(room.id, userId, memberIds),
    ]);
    const hasMore = rows.length > PAGE;
    const page = hasMore ? rows.slice(1) : rows;
    const other =
      room.kind === "direct" ? members.find((m) => m.id !== userId) : undefined;
    return {
      room: {
        key: keyFor(room, userId),
        kind: room.kind,
        title: group?.name ?? other?.name ?? "Chat",
        subtitle: group
          ? `${members.length} members`
          : other
            ? `@${other.username}`
            : "",
        icon: group?.icon ?? null,
        color: group?.color ?? null,
        groupId: group?.id ?? null,
        isOwner: group ? group.userId === userId : true,
        members,
      },
      balance,
      messages: await hydrateMessages(userId, page),
      hasMore,
      ...ticks,
    };
  }

  async messages(userId: number, key: string, query: MessagesQuery) {
    const { room, memberIds } = await this.#open(userId, key);
    const rows = await roomMessages(room.id, userId, query);
    const hasMore = query.after === undefined && rows.length > PAGE;
    return {
      messages: await hydrateMessages(userId, hasMore ? rows.slice(1) : rows),
      hasMore,
      ...(await receipts(room.id, userId, memberIds)),
    };
  }

  async send(userId: number, key: string, body: SendMessage) {
    if (!rateLimitService.hit(`chat:${userId}`, 60, 60_000))
      throw new AppError(429, "You're sending messages too fast");
    const { room } = await this.#open(userId, key);
    const text = body.body.trim();
    if (!text) throw new AppError(400, "Type a message");
    // A reply must point at a message in this same room.
    const replyToId = body.replyToId
      ? ((await inRoomQuery.execute({ id: body.replyToId, roomId: room.id }))
          ?.id ?? null)
      : null;
    const row = await postMessage(room, {
      senderId: userId,
      kind: "text",
      body: text,
      replyToId,
      clientId: body.clientId ?? null,
    });
    const [view] = await hydrateMessages(userId, [row]);
    return view!;
  }

  async sendAttachment(userId: number, key: string, body: SendAttachment) {
    if (!rateLimitService.hit(`chat:${userId}`, 60, 60_000))
      throw new AppError(429, "You're sending messages too fast");
    const { room } = await this.#open(userId, key);
    if (body.clientId) {
      const [again] = await messageByClientIdQuery.execute({
        senderId: userId,
        clientId: body.clientId,
      });
      if (again) return (await hydrateMessages(userId, [again]))[0]!;
    }
    const replyToId = body.replyToId
      ? ((await inRoomQuery.execute({ id: body.replyToId, roomId: room.id }))
          ?.id ?? null)
      : null;
    const file = await attachmentService.storeForChat(userId, body.file);
    try {
      const row = await postMessage(
        room,
        {
          senderId: userId,
          kind: "attachment",
          body: (body.caption ?? "").trim(),
          meta: {
            file: {
              name: file.fileName,
              type: file.contentType,
              size: file.size,
            },
          },
          replyToId,
          clientId: body.clientId ?? null,
        },
        (row) => file.link(row.id),
      );
      const [view] = await hydrateMessages(userId, [row]);
      if (!view?.attachment) await file.discard();
      return view!;
    } catch (e) {
      await file.discard();
      throw e;
    }
  }

  async markRead(userId: number, key: string, id: number) {
    const { room, memberIds } = await this.#open(userId, key);
    await markRead(room.id, userId, id);
    refreshRoom(
      room,
      memberIds.filter((m) => m !== userId),
    );
    chatHub.send(userId, { t: "rooms" });
  }

  async personFor(userId: number, key: string) {
    const opened = await openRoom(userId, key);
    if (opened?.room.kind !== "direct") throw new AppError(404, NOT_FOUND);
    const otherId = opened.memberIds.find((m) => m !== userId)!;
    const found = await linkedPersonQuery.execute({
      userId,
      linkedUserId: otherId,
    });
    if (found) return found.id;
    const [other] = await userNameQuery.execute({ id: otherId });
    const [made] = await db
      .insert(peopleTable)
      .values({ userId, name: other?.name ?? "Friend", linkedUserId: otherId })
      .onConflictDoNothing()
      .returning({ id: peopleTable.id });
    return made!.id;
  }

  async deleteMessage(userId: number, id: number) {
    const [row] = await deleteForEveryoneQuery.execute({ id, userId });
    if (!row) throw new AppError(404, MESSAGE_NOT_FOUND);
    if (row.kind === "attachment") await attachmentService.removeForMessage(id);
    const [room] = await roomQuery.execute({ id: row.roomId });
    if (room) refreshRoom(room, await roomMembers(room));
  }

  // Hiding never touches money: hidden cards keep counting in balances.
  async hide(userId: number, id: number) {
    const room = await this.#memberRoomOf(userId, id);
    await hideQuery.execute({ id, userId });
    this.#refreshOwn(userId, room);
  }

  async unhide(userId: number, id: number) {
    const room = await this.#memberRoomOf(userId, id);
    await unhideQuery.execute({ id, userId });
    this.#refreshOwn(userId, room);
  }

  #refreshOwn(userId: number, room: SelectChatRoom) {
    chatHub.send(userId, { t: "refresh", key: keyFor(room, userId) });
    chatHub.send(userId, { t: "rooms" });
  }
}

export const chatService = new ChatService();
