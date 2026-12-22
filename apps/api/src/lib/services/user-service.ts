import { type DB, db, type TX } from "$/db";
import {
  chatRoomsTable,
  settlementsTable,
  socialAccountsTable,
  splitGroupsTable,
  splitsTable,
  type UserConfig,
  userConfigTable,
  type UserRole,
  usersTable,
} from "$/db/schema";
import { randomAvatarEmoji } from "$/lib/utils/avatar";
import { eq, inArray, or } from "drizzle-orm";

import { accountService } from "./account-service";
import { attachmentService } from "./attachment-service";
import { avatarService } from "./avatar-service";
import { bookService } from "./book-service";
import { coreAuthService } from "./core-auth-service";
import { seedDefaultCategories } from "./default-categories";
import { revokeApple } from "./social-provider";
import { userCacheService } from "./user-cache-service";
import { userConfigService } from "./user-config-service";
import { usernameService } from "./username-service";

/**
 * Inserts a user with a random emoji avatar, their default categories,
 * payment methods and books, and registers the username. Shared by sign-up, admin-created users and
 * the seed. `email` and `username` must already be normalised and checked;
 * the unique indexes still reject a duplicate (see `isUniqueViolation`).
 */
export async function createUser(
  input: {
    name: string;
    email: string;
    username: string;
    /** Null = signs in with Apple or Google only. */
    password: string | null;
    role?: UserRole;
  },
  tx?: DB | TX,
) {
  const passwordHash =
    input.password === null ? null : await Bun.password.hash(input.password);
  const run = async (t: DB | TX) => {
    const [u] = await t
      .insert(usersTable)
      .values({
        name: input.name,
        email: input.email,
        username: input.username,
        passwordHash,
        role: input.role ?? "user",
      })
      .returning();
    if (!u) throw new Error("user insert failed");
    // A random emoji face to start with (merged over `USER_CONFIG`).
    await t.insert(userConfigTable).values({
      userId: u.id,
      config: {
        AVATAR: { KIND: "emoji", EMOJI: randomAvatarEmoji() },
      } as unknown as UserConfig,
    });
    await seedDefaultCategories(t, u.id);
    await accountService.seedDefaults(t, u.id);
    await bookService.seedDefaults(t, u.id);
    return u;
  };
  const user = tx ? await run(tx) : await db.transaction(run);
  usernameService.set(user.id, user.username);
  return user;
}

/**
 * Deletes a user and everything they own (rows cascade), signs them out and
 * forgets them in every cache. Shared by self-deletion and the admin console.
 */
export async function deleteUser(user: { id: number; username: string }) {
  // The attachment rows cascade away with the user, so note their files first.
  const storedKeys = await attachmentService.keysOf(user.id);
  await avatarService.forget(user.id);
  // Same for the Apple link, revoked once the user is gone.
  const links = await db
    .select()
    .from(socialAccountsTable)
    .where(eq(socialAccountsTable.userId, user.id));
  // One cascade from `users` can't do it all, so some rows go first, in the
  // same transaction:
  // - splits (and their shares) and settlements point at the user's people
  //   with RESTRICT, which Postgres checks before the cascade reaches them;
  // - the user's chat rooms (direct, and their groups') would be cascaded
  //   while the same delete sets `sender_id` null on those rooms' messages,
  //   and that update then fails its own `room_id` check.
  await db.transaction(async (t) => {
    await t.delete(splitsTable).where(eq(splitsTable.userId, user.id));
    await t
      .delete(settlementsTable)
      .where(eq(settlementsTable.userId, user.id));
    await t
      .delete(chatRoomsTable)
      .where(
        or(
          eq(chatRoomsTable.userLo, user.id),
          eq(chatRoomsTable.userHi, user.id),
          inArray(
            chatRoomsTable.groupId,
            t
              .select({ id: splitGroupsTable.id })
              .from(splitGroupsTable)
              .where(eq(splitGroupsTable.userId, user.id)),
          ),
        ),
      );
    await t.delete(usersTable).where(eq(usersTable.id, user.id));
  });
  // Only now: if the delete fails the user stays signed in.
  await coreAuthService.revokeAllForUser(user.id);
  userCacheService.invalidate(user.id);
  userConfigService.invalidate(user.id);
  usernameService.remove(user.username);
  attachmentService.deleteStoredObjects(storedKeys).catch(console.error);
  for (const link of links) void revokeApple(link);
}
