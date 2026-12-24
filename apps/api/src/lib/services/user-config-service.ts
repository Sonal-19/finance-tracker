import { db } from "$/db";
import { p, param } from "$/db/prepared";
import { USER_CONFIG, type UserConfig, userConfigTable } from "$/db/schema";
import {
  applyPatch,
  deepMerge,
  type DeepPartial,
  isPlainObject,
} from "$/lib/utils/config";
import { eq, sql } from "drizzle-orm";

export type UserConfigPatch = DeepPartial<UserConfig>;

const MAX_ENTRIES = 10_000;

const configQuery = db
  .select({ config: userConfigTable.config })
  .from(userConfigTable)
  .where(eq(userConfigTable.userId, p("userId")))
  .limit(1)
  .prepare("user_config_get");

// `::text::jsonb`: with a bare jsonb parameter the driver encodes the string again and Postgres stores a JSON string.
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

export function storedConfig(raw: unknown): unknown {
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

// Rows are saved whole, so one without DEFAULTS_VERSION holds the old "dark" default, not a choice.
export function withNewDefaults(raw: unknown): unknown {
  if (!isPlainObject(raw) || !isPlainObject(raw.THEME)) return raw;
  if (raw.THEME.DEFAULTS_VERSION !== undefined) return raw;
  const { SYSTEM_DARK: _old, ...theme } = raw.THEME;
  return { ...raw, THEME: theme };
}

class UserConfigService {
  #cache = new Map<number, UserConfig>();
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

  async #read(userId: number): Promise<UserConfig> {
    const hit = this.#cache.get(userId);
    if (hit) return hit;
    const [row] = await configQuery.execute({ userId });
    const config = deepMerge(
      USER_CONFIG,
      withNewDefaults(storedConfig(row?.config)),
    );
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
