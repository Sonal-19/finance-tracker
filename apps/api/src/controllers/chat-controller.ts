import { and, eq } from "drizzle-orm";
import Elysia, { t } from "elysia";
import { db } from "$/db";
import {
  chatMessageHidesTable,
  chatMessagesTable,
  chatRoomsTable,
  peopleTable,
  splitDisputesTable,
  splitsTable,
  usersTable,
} from "$/db/schema";
import { chatHub } from "$/lib/services/chat-hub";
import {
  announceOnline,
  markDelivered,
  presenceOf,
  receipts,
  socketClosed,
  touchPresence,
  unreadSummary,
} from "$/lib/services/chat-presence";
import {
  disputeRooms,
  hydrateMessages,
  keyFor,
  markRead,
  memberProfiles,
  openRoom,
  PAGE,
  postMessage,
  relayTyping,
  roomBalance,
  roomMembers,
  roomMessages,
  roomsFor,
  splitForParticipant,
} from "$/lib/services/chat-service";
import { rateLimitService } from "$/lib/services/rate-limit-service";
import { fail, ok } from "$/lib/utils";
import { tClientId } from "$/lib/utils/sync";
import { protectedUser } from "$/pre-processor";

const tKey = t.Object({ key: t.String({ pattern: "^[ug]\\d{1,9}$" }) });
const NOT_FOUND = "Chat not found";

/** Posts a dispute step in every room where the owner and the disputer
 * both see the split, so the conversation about it happens right there. */
async function postDispute(
  split: typeof splitsTable.$inferSelect,
  disputerId: number,
  senderId: number,
  step: "opened" | "resolved" | "withdrawn",
  reason: string,
) {
  for (const room of await disputeRooms(split, disputerId))
    await postMessage(room, {
      senderId,
      kind: "dispute",
      splitId: split.id,
      meta: { step, reason, description: split.description },
    });
}

/** The room of message `id`, when `userId` is (still) one of its members. */
async function memberRoomOf(userId: number, id: number) {
  const [row] = await db
    .select({ room: chatRoomsTable })
    .from(chatMessagesTable)
    .innerJoin(chatRoomsTable, eq(chatRoomsTable.id, chatMessagesTable.roomId))
    .where(eq(chatMessagesTable.id, id))
    .limit(1);
  if (!row) return null;
  return (await roomMembers(row.room)).includes(userId) ? row.room : null;
}

export const chatController = new Elysia({
  name: "chat_controller",
  prefix: "/chat",
})
  .use(protectedUser)
  /** Live events for the chat module (see chat-hub.ts). The client sends
   * only typing start/stop and a keep-alive ping (answered with a pong, so
   * a dead mobile connection is noticed and reopened); everything else
   * goes through HTTP. */
  .ws("/ws", {
    body: t.Union([
      t.Object({
        t: t.Literal("typing"),
        key: t.String({ maxLength: 12 }),
        /** Missing = started (older clients). */
        on: t.Optional(t.Boolean()),
      }),
      t.Object({ t: t.Literal("ping") }),
    ]),
    open(ws) {
      const id = ws.data.user.id;
      const wasHere = chatHub.present(id);
      chatHub.add(id, ws);
      touchPresence(id);
      void announceOnline(id, wasHere).catch(() => {});
    },
    close(ws) {
      chatHub.remove(ws.data.user.id, ws);
      // Whoever saw them typing stops seeing it now, not after a timeout.
      chatHub.stopTyping(ws.data.user.id);
      socketClosed(ws.data.user.id);
    },
    message(ws, msg) {
      const u = ws.data.user;
      if (msg.t === "ping") {
        if (rateLimitService.hit(`chatping:${u.id}`, 20, 60_000))
          ws.send(JSON.stringify({ t: "pong" }));
        return;
      }
      // A stop always goes through, so a throttled user never looks stuck.
      const on = msg.on ?? true;
      if (on && !rateLimitService.hit(`typing:${u.id}`, 30, 10_000)) return;
      void relayTyping(u.id, u.name, msg.key, on).catch(() => {});
    },
  })
  .get("/rooms", async ({ user }) => ok(await roomsFor(user.id)))
  /** What the app shell polls (every minute, visible tabs only): unread
   * chats for the floating button. Doubles as the "I'm here" check-in for
   * online / last seen, and marks the new messages delivered. */
  .get("/unread", async ({ user }) => {
    const wasHere = chatHub.present(user.id);
    touchPresence(user.id);
    void announceOnline(user.id, wasHere).catch(() => {});
    const rooms = await unreadSummary(user.id);
    if (rooms.length) {
      const moved = await markDelivered(
        user.id,
        rooms.map((r) => ({ roomId: r.room.id, id: r.maxId })),
      );
      // Senders' grey double ticks.
      for (const r of rooms)
        if (moved.includes(r.room.id))
          for (const m of await roomMembers(r.room))
            if (m !== user.id)
              chatHub.send(m, { t: "refresh", key: keyFor(r.room, m) });
    }
    return ok({
      total: rooms.reduce((a, r) => a + r.n, 0),
      rooms: rooms.length,
      /** The chat with the newest unread message. */
      key: rooms[0] ? keyFor(rooms[0].room, user.id) : null,
    });
  })
  /** Online / last seen of the other members (as the viewer may see it). */
  .get(
    "/rooms/:key/presence",
    async ({ user, params, status }) => {
      const opened = await openRoom(user.id, params.key);
      if (!opened) return status(404, fail(NOT_FOUND));
      return ok(await presenceOf(user.id, opened.memberIds));
    },
    { params: tKey },
  )
  .get(
    "/rooms/:key",
    async ({ user, params, status }) => {
      const opened = await openRoom(user.id, params.key);
      if (!opened) return status(404, fail(NOT_FOUND));
      const { room, memberIds, group } = opened;
      const [rows, balance, members, ticks] = await Promise.all([
        roomMessages(room.id, user.id, {}),
        roomBalance(user.id, room, group),
        memberProfiles(memberIds),
        receipts(room.id, user.id, memberIds),
      ]);
      const hasMore = rows.length > PAGE;
      const page = hasMore ? rows.slice(1) : rows;
      const other =
        room.kind === "direct"
          ? members.find((m) => m.id !== user.id)
          : undefined;
      return ok({
        room: {
          key: keyFor(room, user.id),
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
          /** Group splits live in the owner's books, so only they add them. */
          isOwner: group ? group.userId === user.id : true,
          members,
        },
        balance,
        messages: await hydrateMessages(user.id, page),
        hasMore,
        ...ticks,
      });
    },
    { params: tKey },
  )
  .get(
    "/rooms/:key/messages",
    async ({ user, params, query, status }) => {
      const opened = await openRoom(user.id, params.key);
      if (!opened) return status(404, fail(NOT_FOUND));
      const rows = await roomMessages(opened.room.id, user.id, query);
      const hasMore = query.after === undefined && rows.length > PAGE;
      return ok({
        messages: await hydrateMessages(
          user.id,
          hasMore ? rows.slice(1) : rows,
        ),
        hasMore,
        ...(await receipts(opened.room.id, user.id, opened.memberIds)),
      });
    },
    {
      params: tKey,
      query: t.Object({
        before: t.Optional(t.Numeric({ minimum: 1 })),
        after: t.Optional(t.Numeric({ minimum: 0 })),
      }),
    },
  )
  .post(
    "/rooms/:key/messages",
    async ({ user, params, body, status }) => {
      if (!rateLimitService.hit(`chat:${user.id}`, 60, 60_000))
        return status(429, fail("You're sending messages too fast"));
      const opened = await openRoom(user.id, params.key);
      if (!opened) return status(404, fail(NOT_FOUND));
      const text = body.body.trim();
      if (!text) return status(400, fail("Type a message"));
      // A reply must point at a message in this same room; anything else
      // (gone, another room) just sends it without the quote.
      let replyToId: number | null = null;
      if (body.replyToId) {
        const [orig] = await db
          .select({ id: chatMessagesTable.id })
          .from(chatMessagesTable)
          .where(
            and(
              eq(chatMessagesTable.id, body.replyToId),
              eq(chatMessagesTable.roomId, opened.room.id),
            ),
          )
          .limit(1);
        replyToId = orig?.id ?? null;
      }
      const row = await postMessage(opened.room, {
        senderId: user.id,
        kind: "text",
        body: text,
        replyToId,
        clientId: body.clientId ?? null,
      });
      const [view] = await hydrateMessages(user.id, [row]);
      return ok(view!);
    },
    {
      params: tKey,
      body: t.Object({
        body: t.String({ minLength: 1, maxLength: 4000 }),
        clientId: tClientId,
        replyToId: t.Optional(t.Integer({ minimum: 1 })),
      }),
    },
  )
  .post(
    "/rooms/:key/read",
    async ({ user, params, body, status }) => {
      const opened = await openRoom(user.id, params.key);
      if (!opened) return status(404, fail(NOT_FOUND));
      await markRead(opened.room.id, user.id, body.id);
      // Other members' ticks (with read receipts off only the grey
      // "delivered" can move, which reading implies).
      for (const m of opened.memberIds)
        if (m !== user.id)
          chatHub.send(m, { t: "refresh", key: keyFor(opened.room, m) });
      chatHub.send(user.id, { t: "rooms" });
      return ok(null);
    },
    { params: tKey, body: t.Object({ id: t.Integer({ minimum: 0 }) }) },
  )
  /** My person for the other user of a direct chat, made (and tagged) when
   * missing, so I can add a split with them straight from the chat. */
  .post(
    "/rooms/:key/person",
    async ({ user, params, status }) => {
      const opened = await openRoom(user.id, params.key);
      if (opened?.room.kind !== "direct") return status(404, fail(NOT_FOUND));
      const otherId = opened!.memberIds.find((m) => m !== user.id)!;
      const [found] = await db
        .select({ id: peopleTable.id })
        .from(peopleTable)
        .where(
          and(
            eq(peopleTable.userId, user.id),
            eq(peopleTable.linkedUserId, otherId),
          ),
        )
        .limit(1);
      if (found) return ok({ personId: found.id });
      const [other] = await db
        .select({ name: usersTable.name })
        .from(usersTable)
        .where(eq(usersTable.id, otherId))
        .limit(1);
      const [made] = await db
        .insert(peopleTable)
        .values({
          userId: user.id,
          name: other?.name ?? "Friend",
          linkedUserId: otherId,
        })
        .onConflictDoNothing()
        .returning({ id: peopleTable.id });
      return ok({ personId: made!.id });
    },
    { params: tKey },
  )
  .delete(
    "/messages/:id",
    async ({ user, params, status }) => {
      const [row] = await db
        .update(chatMessagesTable)
        .set({ deletedAt: new Date(), body: "" })
        .where(
          and(
            eq(chatMessagesTable.id, params.id),
            eq(chatMessagesTable.senderId, user.id),
            eq(chatMessagesTable.kind, "text"),
          ),
        )
        .returning({ roomId: chatMessagesTable.roomId });
      if (!row) return status(404, fail("Message not found"));
      const [room] = await db
        .select()
        .from(chatRoomsTable)
        .where(eq(chatRoomsTable.id, row.roomId))
        .limit(1);
      if (room)
        for (const m of await roomMembers(room))
          chatHub.send(m, { t: "refresh", key: keyFor(room, m) });
      return ok(null, "Message deleted");
    },
    { params: t.Object({ id: t.Numeric() }) },
  )
  /** "Delete for me": hides any message (text, card or a deleted
   * placeholder) from this user's view only. Cards keep counting in
   * balances; hiding never touches money. */
  .post(
    "/messages/:id/hide",
    async ({ user, params, status }) => {
      const room = await memberRoomOf(user.id, params.id);
      if (!room) return status(404, fail("Message not found"));
      await db
        .insert(chatMessageHidesTable)
        .values({ messageId: params.id, userId: user.id })
        .onConflictDoNothing();
      // This user's other tabs and devices.
      chatHub.send(user.id, { t: "refresh", key: keyFor(room, user.id) });
      chatHub.send(user.id, { t: "rooms" });
      return ok(null, "Deleted for you");
    },
    { params: t.Object({ id: t.Numeric() }) },
  )
  /** Undo of "delete for me". */
  .delete(
    "/messages/:id/hide",
    async ({ user, params, status }) => {
      const room = await memberRoomOf(user.id, params.id);
      if (!room) return status(404, fail("Message not found"));
      await db
        .delete(chatMessageHidesTable)
        .where(
          and(
            eq(chatMessageHidesTable.messageId, params.id),
            eq(chatMessageHidesTable.userId, user.id),
          ),
        );
      chatHub.send(user.id, { t: "refresh", key: keyFor(room, user.id) });
      chatHub.send(user.id, { t: "rooms" });
      return ok(null);
    },
    { params: t.Object({ id: t.Numeric() }) },
  )
  /* ---------------- disputes ---------------- */
  .post(
    "/splits/:id/dispute",
    async ({ user, params, body, status }) => {
      const split = await splitForParticipant(user.id, params.id);
      if (!split) return status(404, fail("Split not found"));
      const reason = body.reason.trim();
      await db
        .insert(splitDisputesTable)
        .values({ splitId: split.id, userId: user.id, reason })
        .onConflictDoUpdate({
          target: [splitDisputesTable.splitId, splitDisputesTable.userId],
          set: {
            status: "open",
            reason,
            createdAt: new Date(),
            decidedAt: null,
          },
        });
      await postDispute(split, user.id, user.id, "opened", reason);
      return ok({ status: "open" as const }, "Dispute raised");
    },
    {
      params: t.Object({ id: t.Numeric() }),
      body: t.Object({ reason: t.String({ minLength: 2, maxLength: 500 }) }),
    },
  )
  .post(
    "/splits/:id/dispute/withdraw",
    async ({ user, params, status }) => {
      const split = await splitForParticipant(user.id, params.id);
      if (!split) return status(404, fail("Split not found"));
      const [row] = await db
        .update(splitDisputesTable)
        .set({ status: "withdrawn", decidedAt: new Date() })
        .where(
          and(
            eq(splitDisputesTable.splitId, split.id),
            eq(splitDisputesTable.userId, user.id),
            eq(splitDisputesTable.status, "open"),
          ),
        )
        .returning();
      if (!row) return status(404, fail("No open dispute"));
      await postDispute(split, user.id, user.id, "withdrawn", row.reason);
      return ok({ status: "withdrawn" as const }, "Dispute withdrawn");
    },
    { params: t.Object({ id: t.Numeric() }) },
  )
  /** The split's owner settles a dispute (usually after editing the split). */
  .post(
    "/splits/:id/disputes/:userId/resolve",
    async ({ user, params, status }) => {
      const [split] = await db
        .select()
        .from(splitsTable)
        .where(
          and(eq(splitsTable.id, params.id), eq(splitsTable.userId, user.id)),
        )
        .limit(1);
      if (!split) return status(404, fail("Split not found"));
      const [row] = await db
        .update(splitDisputesTable)
        .set({ status: "resolved", decidedAt: new Date() })
        .where(
          and(
            eq(splitDisputesTable.splitId, split.id),
            eq(splitDisputesTable.userId, params.userId),
            eq(splitDisputesTable.status, "open"),
          ),
        )
        .returning();
      if (!row) return status(404, fail("No open dispute"));
      await postDispute(split, params.userId, user.id, "resolved", row.reason);
      return ok({ status: "resolved" as const }, "Dispute resolved");
    },
    { params: t.Object({ id: t.Numeric(), userId: t.Numeric() }) },
  )
  /** Open disputes on my splits (for the Split & share page). */
  .get("/disputes", async ({ user }) => {
    const rows = await db
      .select({
        splitId: splitDisputesTable.splitId,
        description: splitsTable.description,
        userId: splitDisputesTable.userId,
        name: usersTable.name,
        reason: splitDisputesTable.reason,
        createdAt: splitDisputesTable.createdAt,
      })
      .from(splitDisputesTable)
      .innerJoin(splitsTable, eq(splitsTable.id, splitDisputesTable.splitId))
      .innerJoin(usersTable, eq(usersTable.id, splitDisputesTable.userId))
      .where(
        and(
          eq(splitsTable.userId, user.id),
          eq(splitDisputesTable.status, "open"),
        ),
      );
    return ok(rows);
  });
