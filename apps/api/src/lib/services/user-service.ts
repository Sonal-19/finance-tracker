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

export async function createUser(
  input: {
    name: string;
    email: string;
    username: string;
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

export async function deleteUser(user: { id: number; username: string }) {
  const storedKeys = await attachmentService.keysOf(user.id);
  await avatarService.forget(user.id);
  const links = await db
    .select()
    .from(socialAccountsTable)
    .where(eq(socialAccountsTable.userId, user.id));
  // One cascade can't do it all: splits/settlements RESTRICT on people, and chat rooms would cascade while messages' sender_id is being nulled.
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
  await coreAuthService.revokeAllForUser(user.id);
  userCacheService.invalidate(user.id);
  userConfigService.invalidate(user.id);
  usernameService.remove(user.username);
  attachmentService.deleteStoredObjects(storedKeys).catch(console.error);
  for (const link of links) void revokeApple(link);
}
