import { sql } from "drizzle-orm";
import { index, snakeCase } from "drizzle-orm/pg-core";

import {
  agentAccessEnum,
  agentApprovalStateEnum,
  agentKindEnum,
  agentStateEnum,
} from "./enums";
import { usersTable } from "./users";

export const agentsTable = snakeCase.table(
  "agents",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    kind: agentKindEnum().notNull(),
    name: pg.text().notNull(),
    purpose: pg.text(),
    state: agentStateEnum().notNull(),
    access: agentAccessEnum(),
    // Shown to the agent and the user, so the user can tell it is the same request.
    matchCode: pg.text(),
    // Of the invite code while invited, of the agent's token after that.
    secretHash: pg.text().notNull().unique(),
    expiresAt: pg.timestamp({ withTimezone: true }),
    decidedAt: pg.timestamp({ withTimezone: true }),
    lastUsedAt: pg.timestamp({ withTimezone: true }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [index("agents_user_idx").on(t.userId, t.state)],
);

export type SelectAgent = typeof agentsTable.$inferSelect;

export const agentApprovalsTable = snakeCase.table(
  "agent_approvals",
  (pg) => ({
    id: pg.serial().primaryKey(),
    userId: pg
      .integer()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    agentId: pg
      .integer()
      .notNull()
      .references(() => agentsTable.id, { onDelete: "cascade" }),
    // The exact DELETE it allows, once: path and query.
    target: pg.text().notNull(),
    summary: pg.text().notNull(),
    state: agentApprovalStateEnum().notNull().default("pending"),
    expiresAt: pg.timestamp({ withTimezone: true }).notNull(),
    decidedAt: pg.timestamp({ withTimezone: true }),
    createdAt: pg.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    index("agent_approvals_agent_idx").on(t.agentId),
    index("agent_approvals_waiting_idx")
      .on(t.userId)
      .where(sql`${t.state} = 'pending'`),
  ],
);

export type SelectAgentApproval = typeof agentApprovalsTable.$inferSelect;
