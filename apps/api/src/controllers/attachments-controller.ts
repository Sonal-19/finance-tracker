import Elysia from "elysia";
import { attachmentService } from "$/lib/services/attachment-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import {
  ListAttachmentsQuerySchema,
  ReplaceAttachmentSchema,
  UploadAttachmentSchema,
} from "$/lib/validations/attachment-validations";
import { protectedUser } from "$/pre-processor";

/** Bills and receipts kept with a transaction (images and PDFs). */
export const attachmentsController = new Elysia({
  name: "attachments_controller",
  prefix: "/attachments",
})
  .use(protectedUser)
  .get(
    "/",
    async ({ user, query }) =>
      ok(await attachmentService.list(user.id, query.transactionId)),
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
  // A short-lived signed link to the file, for the iPhone app to open a
  // PDF in the system viewer (it can't follow `/file` with its Bearer
  // token). Null when files are kept on the server's disk.
  .get(
    "/:id/url",
    async ({ user, params }) =>
      ok({ url: await attachmentService.url(user.id, params.id) }),
    { params: IdParams },
  )
  // The image's bytes from this origin, so the device can draw it on a
  // canvas to crop it (a signed storage URL is cross-origin).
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
