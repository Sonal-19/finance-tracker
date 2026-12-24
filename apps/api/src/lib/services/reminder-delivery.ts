import { db } from "$/db";
import { type NotificationKind, notificationsTable } from "$/db/schema";
import { channelForKind } from "$/lib/utils/push-channels";

import { pushService } from "./push-service";

export const dayLabel = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

type Delivery = {
  userId: number;
  kind: NotificationKind;
  title: string;
  body: string;
  url: string;
  dedupeKey: string;
  recurringId?: number | null;
  reminderId?: number | null;
  silent?: true;
};

export async function deliver(d: Delivery) {
  const [row] = await db
    .insert(notificationsTable)
    .values({
      userId: d.userId,
      kind: d.kind,
      title: d.title,
      body: d.body,
      url: d.url,
      dedupeKey: d.dedupeKey,
      recurringId: d.recurringId ?? null,
      reminderId: d.reminderId ?? null,
    })
    .onConflictDoNothing()
    .returning({ id: notificationsTable.id });
  if (!row) return false;
  if (d.silent) return true;
  await pushService
    .sendToUser(d.userId, [
      {
        title: d.title,
        body: d.body,
        tag: d.dedupeKey,
        url: d.url,
        channel: channelForKind(d.kind),
      },
    ])
    .catch((err) => console.error("[Reminders] push failed", err));
  return true;
}
