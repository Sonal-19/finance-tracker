import { db } from "$/db";
import { p, param } from "$/db/prepared";
import { USER_CONFIG, type UserConfig, userConfigTable } from "$/db/schema";
import { applyPatch, deepMerge, type DeepPartial } from "$/lib/utils/config";
import { eq, sql } from "drizzle-orm";

export type UserConfigPatch = DeepPartial<UserConfig>;

const MAX_ENTRIES = 10_000;

const configQuery = db
  .select({ config: userConfigTable.config })
  .from(userConfigTable)
  .where(eq(userConfigTable.userId, p("userId")))
  .limit(1)
  .prepare("user_config_get");

/** `::text::jsonb`, not `::jsonb`: with a bare jsonb parameter the driver
 * encodes the already-stringified config once more and Postgres stores a JSON
 * string, not an object. `updatedAt` is set here because `$onUpdate` runs once,
 * when the statement is prepared. */
const saveQuery = db
  .insert(userConfigTable)
  .values({
    userId: param<number>("userId"),
    config: sql`${p("config")}::text::jsonb`,
  })
  .onConflictDoUpdate({
    target: userConfigTable.userId,
    set: { config: sql`excluded.config`, updatedAt: sql`now()` },
  })
  .prepare("user_config_save");

/** Rows saved by the earlier `::jsonb` version hold the config as a JSON string;
 * read as is they'd count as empty and the next save would wipe them. The
 * next save stores them as an object again. */
export function storedConfig(raw: unknown): unknown {
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/**
 * Each user's preferences (`user_config`, one JSONB row per user) merged
 * over the code defaults. Cached in memory after the first read; this
 * process is the only writer (single API instance, like the other caches).
 */
class UserConfigService {
  #cache = new Map<number, UserConfig>();
  /** Per user, the last read or save still running. A save is read, merge,
   * write; two at once (or a cold read overlapping a save) would each start
   * from the same old copy and the later one would undo the earlier. */
  #queue = new Map<number, Promise<unknown>>();

  async get(userId: number): Promise<UserConfig> {
    const hit = this.#cache.get(userId);
    if (hit) return hit;
    return this.#serial(userId, () => this.#read(userId));
  }

  update(userId: number, patch: UserConfigPatch) {
    return this.#serial(userId, async () => {
      const after = applyPatch(USER_CONFIG, await this.#read(userId), patch);
      await saveQuery.execute({ userId, config: JSON.stringify(after) });
      this.#remember(userId, after);
      return after;
    });
  }

  invalidate(userId: number) {
    this.#cache.delete(userId);
  }

  /** Cache first, else the row; only ever called inside `#serial`. */
  async #read(userId: number): Promise<UserConfig> {
    const hit = this.#cache.get(userId);
    if (hit) return hit;
    const [row] = await configQuery.execute({ userId });
    const config = deepMerge(USER_CONFIG, storedConfig(row?.config));
    this.#remember(userId, config);
    return config;
  }

  #serial<T>(userId: number, task: () => Promise<T>): Promise<T> {
    const run = (this.#queue.get(userId) ?? Promise.resolve()).then(task);
    const tail = run.then(
      () => {},
      () => {},
    );
    this.#queue.set(userId, tail);
    void tail.then(() => {
      if (this.#queue.get(userId) === tail) this.#queue.delete(userId);
    });
    return run;
  }

  #remember(userId: number, config: UserConfig) {
    this.#cache.delete(userId);
    if (this.#cache.size >= MAX_ENTRIES) {
      const oldest = this.#cache.keys().next().value;
      if (oldest !== undefined) this.#cache.delete(oldest);
    }
    this.#cache.set(userId, config);
  }
}

export const userConfigService = new UserConfigService();
