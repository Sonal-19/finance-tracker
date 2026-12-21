import { db } from "$/db";
import { p } from "$/db/prepared";
import { userBlocksTable, usersTable } from "$/db/schema";
import { AppError } from "$/lib/errors";
import { and, eq, ilike, ne, or, sql } from "drizzle-orm";

import { avatarService } from "./avatar-service";
import { rateLimitService } from "./rate-limit-service";

/** Typed letters before anyone is listed: fewer would list half the app. */
export const SEARCH_MIN = 4;
const LIMIT = 8;

/**
 * Name and username anywhere in them (`%q%`), email only as the whole
 * address. Best first: username starts with it, then a word of the name,
 * then anywhere. Plain ILIKE: no extension needed, and the user table is
 * small enough to scan.
 */
const searchQuery = db
  .select({
    id: usersTable.id,
    name: usersTable.name,
    username: usersTable.username,
  })
  .from(usersTable)
  .where(
    and(
      eq(usersTable.status, "active"),
      ne(usersTable.id, p("userId")),
      or(
        ilike(usersTable.username, p("like")),
        ilike(usersTable.name, p("like")),
        sql`lower(${usersTable.email}) = ${p("exact")}`,
      ),
    ),
  )
  .orderBy(
    sql`case
      when ${usersTable.username} = ${p("exact")} or lower(${usersTable.email}) = ${p("exact")} then 0
      when ${usersTable.username} ilike ${p("prefix")} then 1
      when ${usersTable.name} ilike ${p("prefix")} or ${usersTable.name} ilike ${p("word")} then 2
      else 3 end`,
    usersTable.username,
  )
  .limit(LIMIT + 20)
  .prepare("user_search");

/** Blocks either way between the viewer and anyone. */
const blocksQuery = db
  .select({
    userId: userBlocksTable.userId,
    blockedUserId: userBlocksTable.blockedUserId,
  })
  .from(userBlocksTable)
  .where(
    or(
      eq(userBlocksTable.userId, p("userId")),
      eq(userBlocksTable.blockedUserId, p("userId")),
    ),
  )
  .prepare("user_search_blocks");

/**
 * "Add a person → On SpentOwl": people by username, name or their exact
 * email (≥ `SEARCH_MIN` letters), so the user picks them instead of typing
 * the exact username. Emails are never returned. Never the viewer, a
 * blocked user or someone who blocked them.
 */
class UserSearchService {
  async search(userId: number, q: string) {
    const text = q.trim().replace(/^@/, "").toLowerCase();
    if (text.length < SEARCH_MIN) return [];
    if (!rateLimitService.hit(`user-search:${userId}`, 60, 60_000))
      throw new AppError(429, "Too many searches. Try again in a minute.");
    const esc = text.replace(/[\\%_]/g, (c) => `\\${c}`);
    const [rows, blocks] = await Promise.all([
      searchQuery.execute({
        userId,
        like: `%${esc}%`,
        prefix: `${esc}%`,
        word: `% ${esc}%`,
        exact: text,
      }),
      blocksQuery.execute({ userId }),
    ]);
    const hidden = new Set(
      blocks.map((b) => (b.userId === userId ? b.blockedUserId : b.userId)),
    );
    const found = rows.filter((r) => !hidden.has(r.id)).slice(0, LIMIT);
    const faces = await avatarService.faces(found.map((r) => r.id));
    return found.map((r) => ({ ...r, avatar: faces.get(r.id)! }));
  }
}

export const userSearchService = new UserSearchService();
