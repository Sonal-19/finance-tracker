import { DATABASE_URL, DB_POOL_MAX } from "$/env";
import { type BunSQLQueryResultHKT, drizzle } from "drizzle-orm/bun-sql";
import type { PgAsyncTransaction } from "drizzle-orm/pg-core";

import { relations } from "./relations";

// Bun.SQL prepares every parameterised query per connection; `.prepare(name)`
// on top also skips drizzle's SQL building on each call. `jit` compiles each
// query's row mapper once instead of walking the selection per row.
export const db = drizzle({
  jit: true,
  connection: {
    url: DATABASE_URL,
    max: DB_POOL_MAX,
    idleTimeout: 300,
    prepare: true,
  },
  relations,
  logger: false,
});

export type DB = typeof db;
export type TX = PgAsyncTransaction<BunSQLQueryResultHKT, typeof relations>;
/** A service method that may run inside a caller's transaction. */
export type Executor = DB | TX;
