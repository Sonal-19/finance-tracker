import { db } from "$/db";
import { p } from "$/db/prepared";
import {
  accountsTable,
  categoriesTable,
  recurringRulesTable,
  remindersTable,
  usersTable,
} from "$/db/schema";
import { and, asc, eq, lte, ne, sql } from "drizzle-orm";

export const M = remindersTable;

const R = recurringRulesTable;

export const listQuery = db
  .select()
  .from(M)
  .where(eq(M.userId, p("userId")))
  .orderBy(asc(ne(M.status, "active")), asc(M.nextAt))
  .prepare("reminder_list");

export const ownedQuery = db.query.remindersTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("reminder_owned");

export const remindingRulesQuery = db
  .select({ rule: R, category: categoriesTable.name })
  .from(R)
  .innerJoin(categoriesTable, eq(categoriesTable.id, R.categoryId))
  .where(
    and(
      eq(R.userId, p("userId")),
      eq(R.status, "active"),
      ne(R.reminder, "off"),
    ),
  )
  .orderBy(asc(R.nextRunDate))
  .prepare("reminder_rules");

export const dueRecurringQuery = db
  .select({
    rule: recurringRulesTable,
    category: categoriesTable.name,
    account: accountsTable.name,
  })
  .from(recurringRulesTable)
  .innerJoin(usersTable, eq(usersTable.id, recurringRulesTable.userId))
  .innerJoin(
    categoriesTable,
    eq(categoriesTable.id, recurringRulesTable.categoryId),
  )
  .innerJoin(accountsTable, eq(accountsTable.id, recurringRulesTable.accountId))
  .where(
    and(
      eq(recurringRulesTable.status, "active"),
      ne(recurringRulesTable.reminder, "off"),
      lte(recurringRulesTable.nextRunDate, p("horizon")),
      eq(usersTable.status, "active"),
      sql`(${recurringRulesTable.endDate} is null or ${recurringRulesTable.nextRunDate} <= ${recurringRulesTable.endDate})`,
    ),
  )
  .prepare("reminder_due_recurring");

export const dueCustomQuery = db
  .select({ r: remindersTable })
  .from(remindersTable)
  .innerJoin(usersTable, eq(usersTable.id, remindersTable.userId))
  .where(
    and(
      eq(remindersTable.status, "active"),
      lte(remindersTable.nextAt, p("now")),
      eq(usersTable.status, "active"),
    ),
  )
  .prepare("reminder_due_custom");
