import { db } from "$/db";
import { p, variants } from "$/db/prepared";
import {
  accountsTable,
  adminActionsTable,
  attachmentsTable,
  authsTable,
  booksTable,
  passkeysTable,
  peopleTable,
  type SelectAuth,
  splitsTable,
  transactionsTable,
  usersTable,
} from "$/db/schema";
import { APP_TZ } from "$/env";
import { describeDevice } from "$/lib/utils/device";
import { and, count, desc, eq, gt, ilike, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

const tz = sql.raw(`'${APP_TZ.replace(/'/g, "''")}'`);

const signupDay = sql<string>`to_char(${usersTable.createdAt} at time zone ${tz}, 'YYYY-MM-DD')`;

const signinDay = sql<string>`to_char(${authsTable.createdAt} at time zone ${tz}, 'YYYY-MM-DD')`;

const profileColumns = {
  id: usersTable.id,
  name: usersTable.name,
  email: usersTable.email,
  username: usersTable.username,
  role: usersTable.role,
  masterSince: usersTable.masterSince,
  status: usersTable.status,
  suspendedAt: usersTable.suspendedAt,
  createdAt: usersTable.createdAt,
};

export const findUserQuery = db
  .select(profileColumns)
  .from(usersTable)
  .where(eq(usersTable.id, p("id")))
  .limit(1)
  .prepare("admin_find_user");

export const emailOwnerQuery = db
  .select({ id: usersTable.id })
  .from(usersTable)
  .where(eq(usersTable.email, p("email")))
  .prepare("admin_email_owner");

export const sessionOwnerQuery = db
  .select({ userId: authsTable.userId, details: authsTable.details })
  .from(authsTable)
  .where(eq(authsTable.id, p("id")))
  .limit(1)
  .prepare("admin_session_owner");

const liveSession = () =>
  and(eq(authsTable.state, "active"), gt(authsTable.expiresAt, sql`now()`));

const sessionColumns = {
  id: authsTable.id,
  state: authsTable.state,
  ip: authsTable.ip,
  details: authsTable.details,
  createdAt: authsTable.createdAt,
  lastSeenAt: authsTable.lastSeenAt,
  expiresAt: authsTable.expiresAt,
  token: authsTable.token,
};

type SessionRow = Omit<SelectAuth, "userId" | "device">;

export const serializeSession = (
  { token, details, lastSeenAt, ...row }: SessionRow,
  ownToken: string | null,
) => ({
  ...row,
  ...describeDevice(details?.userAgent, details?.app),
  lastSeenAt: lastSeenAt ?? row.createdAt,
  current: token === ownToken,
});

export const userStatsQuery = db
  .select({
    total: count(),
    admins: count(sql`case when ${usersTable.role} = 'admin' then 1 end`),
    suspended: count(
      sql`case when ${usersTable.status} = 'suspended' then 1 end`,
    ),
    today: count(sql`case when ${signupDay} = ${p("today")} then 1 end`),
    last7: count(sql`case when ${signupDay} >= ${p("weekStart")} then 1 end`),
    last30: count(sql`case when ${signupDay} >= ${p("from")} then 1 end`),
  })
  .from(usersTable)
  .prepare("admin_user_stats");

export const sessionStatsQuery = db
  .select({
    active: count(),
    activeUsers: sql<number>`count(distinct ${authsTable.userId})::int`,
  })
  .from(authsTable)
  .where(liveSession())
  .prepare("admin_session_stats");

export const txnStatsQuery = db
  .select({
    total: count(),
    last7: count(
      sql`case when ${transactionsTable.createdAt} > ${p("weekAgo")} then 1 end`,
    ),
  })
  .from(transactionsTable)
  .prepare("admin_txn_stats");

export const splitCountQuery = db
  .select({ total: count() })
  .from(splitsTable)
  .prepare("admin_split_count");

export const signupsPerDayQuery = db
  .select({ date: signupDay, count: count() })
  .from(usersTable)
  .where(sql`${signupDay} >= ${p("from")}`)
  .groupBy(signupDay)
  .prepare("admin_signups_per_day");

export const liveDevicesQuery = db
  .select({ details: authsTable.details })
  .from(authsTable)
  .where(liveSession())
  .prepare("admin_live_devices");

export const signinsPerDayQuery = db
  .select({ date: signinDay, count: count() })
  .from(authsTable)
  .where(sql`${signinDay} >= ${p("from")}`)
  .groupBy(signinDay)
  .prepare("admin_signins_per_day");

const userFilter = (shape: string) =>
  and(
    shape.includes("q")
      ? or(
          ilike(usersTable.name, p("like")),
          ilike(usersTable.email, p("like")),
          ilike(usersTable.username, p("like")),
        )
      : undefined,
    shape.includes("s") ? eq(usersTable.status, p("status")) : undefined,
    shape.includes("r") ? eq(usersTable.role, p("role")) : undefined,
  );

export const userListQuery = variants((shape: string) =>
  db
    .select({
      ...profileColumns,
      transactions: sql<number>`(select count(*)::int from ${transactionsTable} where ${transactionsTable.userId} = "users"."id")`,
      lastLoginAt: sql<
        string | null
      >`(select max(${authsTable.createdAt}) from ${authsTable} where ${authsTable.userId} = "users"."id")`,
      activeSessions: sql<number>`(select count(*)::int from ${authsTable} where ${authsTable.userId} = "users"."id" and ${authsTable.state} = 'active' and ${authsTable.expiresAt} > now())`,
    })
    .from(usersTable)
    .where(userFilter(shape))
    .orderBy(desc(usersTable.createdAt), desc(usersTable.id))
    .limit(p("limit"))
    .offset(p("offset"))
    .prepare(`admin_users_${shape || "all"}`),
);

export const userCountQuery = variants((shape: string) =>
  db
    .select({ n: count() })
    .from(usersTable)
    .where(userFilter(shape))
    .prepare(`admin_user_count_${shape || "all"}`),
);

const countFor = (
  table:
    | typeof transactionsTable
    | typeof splitsTable
    | typeof accountsTable
    | typeof booksTable
    | typeof peopleTable
    | typeof passkeysTable,
  name: string,
) =>
  db
    .select({ n: count() })
    .from(table)
    .where(eq(table.userId, p("userId")))
    .prepare(`admin_count_${name}`);

export const countOf = {
  transactions: countFor(transactionsTable, "transactions"),
  splits: countFor(splitsTable, "splits"),
  accounts: countFor(accountsTable, "accounts"),
  books: countFor(booksTable, "books"),
  people: countFor(peopleTable, "people"),
  passkeys: countFor(passkeysTable, "passkeys"),
};

export const userFilesQuery = db
  .select({
    n: count(),
    bytes: sql<string>`coalesce(sum(${attachmentsTable.size}), 0)`,
  })
  .from(attachmentsTable)
  .where(eq(attachmentsTable.userId, p("userId")))
  .prepare("admin_user_files");

export const userSessionsQuery = db
  .select(sessionColumns)
  .from(authsTable)
  .where(eq(authsTable.userId, p("userId")))
  .orderBy(
    sql`(${authsTable.state} = 'active' and ${authsTable.expiresAt} > now()) desc`,
    desc(authsTable.createdAt),
  )
  .limit(50)
  .prepare("admin_user_sessions");

const actionAdmin = alias(usersTable, "admin");

const actionTarget = alias(usersTable, "target");

export const userActionsQuery = db
  .select({
    id: adminActionsTable.id,
    action: adminActionsTable.action,
    details: adminActionsTable.details,
    createdAt: adminActionsTable.createdAt,
    adminName: actionAdmin.name,
    targetName: actionTarget.name,
  })
  .from(adminActionsTable)
  .leftJoin(actionAdmin, eq(actionAdmin.id, adminActionsTable.adminId))
  .leftJoin(actionTarget, eq(actionTarget.id, adminActionsTable.targetUserId))
  .where(eq(adminActionsTable.targetUserId, p("userId")))
  .orderBy(desc(adminActionsTable.createdAt))
  .limit(20)
  .prepare("admin_user_actions");

const sessionFilter = (shape: string) =>
  and(
    liveSession(),
    shape === "q"
      ? or(
          ilike(usersTable.name, p("like")),
          ilike(usersTable.email, p("like")),
          ilike(usersTable.username, p("like")),
          ilike(authsTable.device, p("like")),
          ilike(authsTable.ip, p("like")),
        )
      : undefined,
  );

export const liveSessionsQuery = variants((shape: string) =>
  db
    .select({
      ...sessionColumns,
      userId: usersTable.id,
      name: usersTable.name,
      username: usersTable.username,
      email: usersTable.email,
      role: usersTable.role,
      masterSince: usersTable.masterSince,
    })
    .from(authsTable)
    .innerJoin(usersTable, eq(usersTable.id, authsTable.userId))
    .where(sessionFilter(shape))
    .orderBy(
      desc(sql`coalesce(${authsTable.lastSeenAt}, ${authsTable.createdAt})`),
      desc(authsTable.id),
    )
    .limit(p("limit"))
    .offset(p("offset"))
    .prepare(`admin_live_sessions_${shape}`),
);

export const liveSessionCountQuery = variants((shape: string) =>
  db
    .select({ n: count() })
    .from(authsTable)
    .innerJoin(usersTable, eq(usersTable.id, authsTable.userId))
    .where(sessionFilter(shape))
    .prepare(`admin_live_session_count_${shape}`),
);

export const activityQuery = db
  .select({
    id: adminActionsTable.id,
    action: adminActionsTable.action,
    details: adminActionsTable.details,
    createdAt: adminActionsTable.createdAt,
    adminId: adminActionsTable.adminId,
    adminName: actionAdmin.name,
    adminUsername: actionAdmin.username,
    targetId: adminActionsTable.targetUserId,
    targetName: actionTarget.name,
    targetUsername: actionTarget.username,
  })
  .from(adminActionsTable)
  .leftJoin(actionAdmin, eq(actionAdmin.id, adminActionsTable.adminId))
  .leftJoin(actionTarget, eq(actionTarget.id, adminActionsTable.targetUserId))
  .orderBy(desc(adminActionsTable.createdAt), desc(adminActionsTable.id))
  .limit(p("limit"))
  .offset(p("offset"))
  .prepare("admin_activity");

export const activityCountQuery = db
  .select({ n: count() })
  .from(adminActionsTable)
  .prepare("admin_activity_count");
