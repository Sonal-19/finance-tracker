import { tClientId } from "$/lib/utils/sync";
import { t } from "elysia";

import { tId } from "./_common";

/** `u<userId>` (direct) or `g<groupId>` (group), from the viewer's side. */
export const RoomKeyParams = t.Object({
  key: t.String({ pattern: "^[ug]\\d{1,9}$" }),
});
export const MessagesQuerySchema = t.Object({
  before: t.Optional(t.Numeric({ minimum: 1 })),
  after: t.Optional(t.Numeric({ minimum: 0 })),
});
export const SendMessageSchema = t.Object({
  body: t.String({ minLength: 1, maxLength: 4000 }),
  clientId: tClientId,
  replyToId: t.Optional(t.Integer({ minimum: 1 })),
});
/** Multipart: a photo or PDF (checked from its bytes by the attachment
 * service), with an optional caption and quote. */
export const SendAttachmentSchema = t.Object({
  file: t.File(),
  caption: t.Optional(t.String({ maxLength: 4000 })),
  clientId: tClientId,
  replyToId: t.Optional(t.Numeric({ minimum: 1 })),
});
export const MarkReadSchema = t.Object({ id: t.Integer({ minimum: 0 }) });
export const DisputeSchema = t.Object({
  reason: t.String({ minLength: 2, maxLength: 500 }),
});
export const ResolveDisputeParams = t.Object({ id: tId, userId: tId });
/** What the client may send on the socket: typing and a keep-alive ping. */
export const ChatSocketSchema = t.Union([
  t.Object({
    t: t.Literal("typing"),
    key: t.String({ maxLength: 12 }),
    /** Missing = started (older clients). */
    on: t.Optional(t.Boolean()),
  }),
  t.Object({ t: t.Literal("ping") }),
]);

export type MessagesQuery = typeof MessagesQuerySchema.static;
export type SendMessage = typeof SendMessageSchema.static;
export type SendAttachment = typeof SendAttachmentSchema.static;
