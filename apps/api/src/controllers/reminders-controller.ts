import Elysia from "elysia";
import { notificationService } from "$/lib/services/notification-service";
import { reminderService } from "$/lib/services/reminder-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import {
  CreateReminderSchema,
  MarkReadSchema,
  MarkUnreadSchema,
  UpdateReminderSchema,
} from "$/lib/validations/reminder-validations";
import { protectedUser } from "$/pre-processor";

/** The user's own reminders (Reminders tab). */
export const remindersController = new Elysia({
  name: "reminders_controller",
  prefix: "/reminders",
})
  .use(protectedUser)
  .get("/", async ({ user }) => ok(await reminderService.list(user.id)))
  .post(
    "/",
    async ({ user, body }) =>
      ok(await reminderService.create(user.id, body), "Reminder set"),
    {
      body: CreateReminderSchema,
    },
  )
  .patch(
    "/:id",
    async ({ user, params, body }) => {
      const { reminder, message } = await reminderService.update(
        user.id,
        params.id,
        body,
      );
      return ok(reminder, message);
    },
    { params: IdParams, body: UpdateReminderSchema },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      await reminderService.remove(user.id, params.id);
      return ok(null, "Reminder deleted");
    },
    { params: IdParams },
  )
  .get("/upcoming", async ({ user }) =>
    ok(await reminderService.upcoming(user.id)),
  );

/** The in-app inbox: every reminder that went out. */
export const notificationsController = new Elysia({
  name: "notifications_controller",
  prefix: "/notifications",
})
  .use(protectedUser)
  .get("/", async ({ user }) => ok(await notificationService.inbox(user.id)))
  .post(
    "/read",
    async ({ user, body }) => {
      await notificationService.markRead(user.id, body.ids);
      return ok(null);
    },
    { body: MarkReadSchema },
  )
  .post(
    "/unread",
    async ({ user, body }) => {
      await notificationService.markUnread(user.id, body.ids);
      return ok(null);
    },
    { body: MarkUnreadSchema },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      await notificationService.dismiss(user.id, params.id);
      return ok(null, "Notification removed");
    },
    { params: IdParams },
  )
  .delete("/", async ({ user }) => {
    await notificationService.clear(user.id);
    return ok(null, "Notifications cleared");
  });
