import { index, primaryKey, snakeCase } from "drizzle-orm/pg-core";

import { peopleTable } from "./people.sql";
import { splitGroupsTable } from "./split-groups.sql";

export const splitGroupMembersTable = snakeCase.table(
  "split_group_members",
  (pg) => ({
    groupId: pg
      .integer()
      .notNull()
      .references(() => splitGroupsTable.id, { onDelete: "cascade" }),
    personId: pg
      .integer()
      .notNull()
      .references(() => peopleTable.id, { onDelete: "cascade" }),
  }),
  (t) => [
    primaryKey({ columns: [t.groupId, t.personId] }),
    index("split_group_members_person_idx").on(t.personId),
  ],
);
