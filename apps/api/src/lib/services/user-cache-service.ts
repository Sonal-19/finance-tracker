import { db } from "$/db";
import { type SelectUser, usersTable } from "$/db/schema";
import { eq, sql } from "drizzle-orm";

const TTL_MS = 60_000;
const MAX_ENTRIES = 10_000;

const userById = db
  .select()
  .from(usersTable)
  .where(eq(usersTable.id, sql.placeholder("id")))
  .limit(1)
  .prepare("user_by_id");

// Every write to `users` must call `set` or `invalidate`.
class UserCacheService {
  #cache = new Map<number, { user: SelectUser; at: number }>();

  async get(id: number): Promise<SelectUser | undefined> {
    const hit = this.#cache.get(id);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.user;
    const [user] = await userById.execute({ id });
    if (user) this.set(user);
    else this.#cache.delete(id);
    return user;
  }

  set(user: SelectUser) {
    this.#cache.delete(user.id);
    if (this.#cache.size >= MAX_ENTRIES) {
      const oldest = this.#cache.keys().next().value;
      if (oldest !== undefined) this.#cache.delete(oldest);
    }
    this.#cache.set(user.id, { user, at: Date.now() });
  }

  invalidate(id: number) {
    this.#cache.delete(id);
  }
}

export const userCacheService = new UserCacheService();
