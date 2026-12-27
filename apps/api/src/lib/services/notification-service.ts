import { db } from "$/db";
import { p } from "$/db/prepared";
import { notificationsTable as N } from "$/db/schema";
import { AppError } from "$/lib/errors";
import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";

const INBOX_SIZE = 50;

const inboxQuery = db
  .select()
  .from(N)
  .where(and(eq(N.userId, p("userId")), isNull(N.dismissedAt)))
  .orderBy(desc(N.createdAt), desc(N.id))
  .limit(INBOX_SIZE)
  .prepare("notification_inbox");

const unreadQuery = db
  .select({ n: count() })
  .from(N)
  .where(
    and(eq(N.userId, p("userId")), isNull(N.readAt), isNull(N.dismissedAt)),
  )
  .prepare("notification_unread");

// Rows are hidden (`dismissed_at`), never deleted: `dedupe_key` stops the scheduler sending a slot again.
class NotificationService {
  async inbox(userId: number) {
    const [items, [unread]] = await Promise.all([
      inboxQuery.execute({ userId }),
      unreadQuery.execute({ userId }),
    ]);
    return { items, unread: unread!.n };
  }

  async markRead(userId: number, ids?: number[]) {
    await db
      .update(N)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(N.userId, userId),
          isNull(N.readAt),
          ids?.length ? inArray(N.id, ids) : undefined,
        ),
      );
  }

  async readByKey(userId: number, dedupeKey: string) {
    await db
      .update(N)
      .set({ readAt: new Date() })
      .where(
        and(eq(N.userId, userId), eq(N.dedupeKey, dedupeKey), isNull(N.readAt)),
      );
  }

  async markUnread(userId: number, ids: number[]) {
    await db
      .update(N)
      .set({ readAt: null })
      .where(
        and(eq(N.userId, userId), isNull(N.dismissedAt), inArray(N.id, ids)),
      );
  }

  async dismiss(userId: number, id: number) {
    const now = new Date();
    const [row] = await db
      .update(N)
      .set({ dismissedAt: now, readAt: sql`coalesce(${N.readAt}, ${now})` })
      .where(and(eq(N.id, id), eq(N.userId, userId)))
      .returning({ id: N.id });
    if (!row) throw new AppError(404, "Notification not found");
  }

  async clear(userId: number) {
    const now = new Date();
    await db
      .update(N)
      .set({ dismissedAt: now, readAt: sql`coalesce(${N.readAt}, ${now})` })
      .where(and(eq(N.userId, userId), isNull(N.dismissedAt)));
  }
}

export const notificationService = new NotificationService();
