import { attachmentService } from "$/lib/services/attachment-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import {
  ListAttachmentsQuerySchema,
  ReplaceAttachmentSchema,
  UploadAttachmentSchema,
} from "$/lib/validations/attachment-validations";
import { protectedUser } from "$/pre-processor";
import Elysia from "elysia";

export const attachmentsController = new Elysia({
  name: "attachments_controller",
  prefix: "/attachments",
})
  .use(protectedUser)
  .get(
    "/",
    async ({ user, query }) => ok(await attachmentService.list(user.id, query)),
    { query: ListAttachmentsQuerySchema },
  )
  .post(
    "/",
    async ({ user, body }) =>
      ok(await attachmentService.upload(user.id, body), "File attached"),
    { body: UploadAttachmentSchema },
  )
  .get(
    "/:id/file",
    ({ user, params }) => attachmentService.file(user.id, params.id),
    { params: IdParams },
  )
  .get(
    "/:id/url",
    async ({ user, params }) =>
      ok({ url: await attachmentService.url(user.id, params.id) }),
    { params: IdParams },
  )
  .get(
    "/:id/download",
    ({ user, params }) => attachmentService.file(user.id, params.id, true),
    { params: IdParams },
  )
  .get(
    "/:id/bytes",
    ({ user, params }) => attachmentService.bytes(user.id, params.id),
    { params: IdParams },
  )
  .put(
    "/:id/file",
    async ({ user, params, body }) =>
      ok(
        await attachmentService.replace(user.id, params.id, body.file),
        "Image updated",
      ),
    { params: IdParams, body: ReplaceAttachmentSchema },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      await attachmentService.remove(user.id, params.id);
      return ok(null, "File removed");
    },
    { params: IdParams },
  );
