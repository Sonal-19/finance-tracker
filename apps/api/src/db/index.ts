import { DATABASE_URL, DB_POOL_MAX } from "$/env";
import { type BunSQLQueryResultHKT, drizzle } from "drizzle-orm/bun-sql";
import type { PgAsyncTransaction } from "drizzle-orm/pg-core";

import { relations } from "./relations";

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
export type Executor = DB | TX;
