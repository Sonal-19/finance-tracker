import { snakeCase } from "drizzle-orm/pg-core";

import { usersTable } from "../users/users.sql";
import type { SystemConfig } from "./system-config.sql";

/** Audit trail for system_config: the singleton row is otherwise
 * overwritten with no record of who changed what. */
export const systemConfigHistoryTable = snakeCase.table(
  "system_config_history",
  (pg) => ({
    id: pg.serial().primaryKey(),
    /** null once the admin who made the change deletes their account */
    modifiedBy: pg.integer().references(() => usersTable.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    /** full before/after snapshot of the entire config */
    details: pg
      .jsonb()
      .$type<{ before: SystemConfig; after: SystemConfig }>()
      .notNull(),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
);
