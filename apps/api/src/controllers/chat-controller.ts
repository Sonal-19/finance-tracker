import { chatHub } from "$/lib/services/chat-hub";
import {
  announceOnline,
  socketClosed,
  touchPresence,
} from "$/lib/services/chat-presence";
import { chatService, relayTyping } from "$/lib/services/chat-service";
import { rateLimitService } from "$/lib/services/rate-limit-service";
import { splitDisputeService } from "$/lib/services/split-dispute-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import {
  ChatSocketSchema,
  DisputeSchema,
  MarkReadSchema,
  MessagesQuerySchema,
  ResolveDisputeParams,
  RoomKeyParams,
  SendAttachmentSchema,
  SendMessageSchema,
} from "$/lib/validations/chat-validations";
import { protectedUser } from "$/pre-processor";
import Elysia from "elysia";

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
    body: ChatSocketSchema,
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
  .get("/rooms", async ({ user }) => ok(await chatService.rooms(user.id)))
  /** What the app shell polls (every minute, visible tabs only): unread
   * chats for the floating button, plus the online check-in. */
  .get("/unread", async ({ user }) => ok(await chatService.unread(user.id)))
  /** Online / last seen of the other members (as the viewer may see it). */
  .get(
    "/rooms/:key/presence",
    async ({ user, params }) =>
      ok(await chatService.presence(user.id, params.key)),
    { params: RoomKeyParams },
  )
  .get(
    "/rooms/:key",
    async ({ user, params }) => ok(await chatService.room(user.id, params.key)),
    { params: RoomKeyParams },
  )
  .get(
    "/rooms/:key/messages",
    async ({ user, params, query }) =>
      ok(await chatService.messages(user.id, params.key, query)),
    { params: RoomKeyParams, query: MessagesQuerySchema },
  )
  .post(
    "/rooms/:key/messages",
    async ({ user, params, body }) =>
      ok(await chatService.send(user.id, params.key, body)),
    { params: RoomKeyParams, body: SendMessageSchema },
  )
  /** A photo or PDF (multipart); read back through `/api/attachments/:id`,
   * which lets every member of the room in. */
  .post(
    "/rooms/:key/attachments",
    async ({ user, params, body }) =>
      ok(await chatService.sendAttachment(user.id, params.key, body)),
    { params: RoomKeyParams, body: SendAttachmentSchema },
  )
  .post(
    "/rooms/:key/read",
    async ({ user, params, body }) => {
      await chatService.markRead(user.id, params.key, body.id);
      return ok(null);
    },
    { params: RoomKeyParams, body: MarkReadSchema },
  )
  /** My person for the other user of a direct chat (made when missing). */
  .post(
    "/rooms/:key/person",
    async ({ user, params }) =>
      ok({ personId: await chatService.personFor(user.id, params.key) }),
    { params: RoomKeyParams },
  )
  .delete(
    "/messages/:id",
    async ({ user, params }) => {
      await chatService.deleteMessage(user.id, params.id);
      return ok(null, "Message deleted");
    },
    { params: IdParams },
  )
  /** "Delete for me". */
  .post(
    "/messages/:id/hide",
    async ({ user, params }) => {
      await chatService.hide(user.id, params.id);
      return ok(null, "Deleted for you");
    },
    { params: IdParams },
  )
  /** Undo of "delete for me". */
  .delete(
    "/messages/:id/hide",
    async ({ user, params }) => {
      await chatService.unhide(user.id, params.id);
      return ok(null);
    },
    { params: IdParams },
  )
  /* ---------------- disputes ---------------- */
  .post(
    "/splits/:id/dispute",
    async ({ user, params, body }) => {
      await splitDisputeService.open(user.id, params.id, body.reason);
      return ok({ status: "open" as const }, "Dispute raised");
    },
    { params: IdParams, body: DisputeSchema },
  )
  .post(
    "/splits/:id/dispute/withdraw",
    async ({ user, params }) => {
      await splitDisputeService.withdraw(user.id, params.id);
      return ok({ status: "withdrawn" as const }, "Dispute withdrawn");
    },
    { params: IdParams },
  )
  /** The split's owner settles a dispute (usually after editing the split). */
  .post(
    "/splits/:id/disputes/:userId/resolve",
    async ({ user, params }) => {
      await splitDisputeService.resolve(user.id, params.id, params.userId);
      return ok({ status: "resolved" as const }, "Dispute resolved");
    },
    { params: ResolveDisputeParams },
  )
  /** Open disputes on my splits (for the Split & share page). */
  .get("/disputes", async ({ user }) =>
    ok(await splitDisputeService.listOpen(user.id)),
  );
