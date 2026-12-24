import { db } from "$/db";
import { anyOf, p } from "$/db/prepared";
import {
  categoriesTable,
  peopleTable,
  recurringRulesTable,
  recurringSharesTable,
  usersTable,
} from "$/db/schema";
import { and, eq, ne } from "drizzle-orm";

export const R = recurringRulesTable;

export const S = recurringSharesTable;

export const userQuery = db
  .select({
    id: usersTable.id,
    name: usersTable.name,
    username: usersTable.username,
  })
  .from(usersTable)
  .where(eq(usersTable.id, p("id")))
  .limit(1)
  .prepare("rshare_user");

export const categoryNameQuery = db
  .select({ name: categoriesTable.name })
  .from(categoriesTable)
  .where(eq(categoriesTable.id, p("id")))
  .limit(1)
  .prepare("rshare_category_name");

export const ruleQuery = db
  .select()
  .from(R)
  .where(eq(R.id, p("id")))
  .limit(1)
  .prepare("rshare_rule");

export const sharesOfRuleQuery = db
  .select()
  .from(S)
  .where(eq(S.ruleId, p("ruleId")))
  .prepare("rshare_of_rule");

export const liveSharesOfRuleQuery = db
  .select()
  .from(S)
  .where(and(eq(S.ruleId, p("ruleId")), ne(S.status, "declined")))
  .prepare("rshare_live_of_rule");

export const shareOfCopyQuery = db
  .select()
  .from(S)
  .where(eq(S.copyRuleId, p("copyRuleId")))
  .limit(1)
  .prepare("rshare_of_copy");

export const hasSharesQuery = db
  .select({ id: S.id })
  .from(S)
  .where(eq(S.ruleId, p("ruleId")))
  .limit(1)
  .prepare("rshare_has");

export const sharesOfPersonQuery = db
  .select({ share: S, rule: R })
  .from(S)
  .innerJoin(R, eq(R.id, S.ruleId))
  .where(and(eq(S.ownerId, p("ownerId")), eq(S.personId, p("personId"))))
  .prepare("rshare_of_person");

export const invitationQuery = db
  .select({ share: S, rule: R })
  .from(S)
  .innerJoin(R, eq(R.id, S.ruleId))
  .where(and(eq(S.id, p("id")), eq(S.userId, p("userId"))))
  .limit(1)
  .prepare("rshare_invitation");

export const incomingQuery = db
  .select({
    share: S,
    rule: R,
    ownerName: usersTable.name,
    ownerUsername: usersTable.username,
    category: {
      id: categoriesTable.id,
      name: categoriesTable.name,
      icon: categoriesTable.icon,
      color: categoriesTable.color,
    },
  })
  .from(S)
  .innerJoin(R, eq(R.id, S.ruleId))
  .innerJoin(usersTable, eq(usersTable.id, S.ownerId))
  .innerJoin(categoriesTable, eq(categoriesTable.id, R.categoryId))
  .where(
    and(
      eq(S.userId, p("userId")),
      eq(S.status, "pending"),
      ne(R.status, "completed"),
    ),
  )
  .orderBy(S.createdAt)
  .prepare("rshare_incoming");

export const sharesOfRulesQuery = db
  .select({ share: S, name: peopleTable.name, username: usersTable.username })
  .from(S)
  .innerJoin(peopleTable, eq(peopleTable.id, S.personId))
  .innerJoin(usersTable, eq(usersTable.id, S.userId))
  .where(anyOf(S.ruleId, "ids"))
  .orderBy(peopleTable.name)
  .prepare("rshare_of_rules");

export const sourcesQuery = db
  .select({
    shareId: S.id,
    copyRuleId: S.copyRuleId,
    ownerName: usersTable.name,
    ownerUsername: usersTable.username,
    ownerAmount: R.amount,
  })
  .from(S)
  .innerJoin(usersTable, eq(usersTable.id, S.ownerId))
  .innerJoin(R, eq(R.id, S.ruleId))
  .where(anyOf(S.copyRuleId, "ids"))
  .prepare("rshare_sources");

export const ownedPeopleQuery = db
  .select()
  .from(peopleTable)
  .where(and(eq(peopleTable.userId, p("userId")), anyOf(peopleTable.id, "ids")))
  .prepare("rshare_owned_people");
