import { chatHub } from "$/lib/services/chat-hub";
import {
  announceOnline,
  socketClosed,
  touchPresence,
} from "$/lib/services/chat-presence";
import { chatService } from "$/lib/services/chat-service";
import { relayTyping } from "$/lib/services/chat/typing";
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
      // A stop always goes through, so a throttled user never looks stuck typing.
      const on = msg.on ?? true;
      if (on && !rateLimitService.hit(`typing:${u.id}`, 30, 10_000)) return;
      void relayTyping(u.id, u.name, msg.key, on).catch(() => {});
    },
  })
  .get("/rooms", async ({ user }) => ok(await chatService.rooms(user.id)))
  .get("/unread", async ({ user }) => ok(await chatService.unread(user.id)))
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
  .post(
    "/messages/:id/hide",
    async ({ user, params }) => {
      await chatService.hide(user.id, params.id);
      return ok(null, "Deleted for you");
    },
    { params: IdParams },
  )
  .delete(
    "/messages/:id/hide",
    async ({ user, params }) => {
      await chatService.unhide(user.id, params.id);
      return ok(null);
    },
    { params: IdParams },
  )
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
  .post(
    "/splits/:id/disputes/:userId/resolve",
    async ({ user, params }) => {
      await splitDisputeService.resolve(user.id, params.id, params.userId);
      return ok({ status: "resolved" as const }, "Dispute resolved");
    },
    { params: ResolveDisputeParams },
  )
  .get("/disputes", async ({ user }) =>
    ok(await splitDisputeService.listOpen(user.id)),
  );
