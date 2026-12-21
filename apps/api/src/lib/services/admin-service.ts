import { db } from "$/db";
import { p, variants } from "$/db/prepared";
import {
  accountsTable,
  adminActionsTable,
  type AdminActionType,
  adminGrantsTable,
  type AdminPermission,
  attachmentsTable,
  authsTable,
  booksTable,
  passkeysTable,
  peopleTable,
  type SelectAuth,
  type SelectUser,
  splitsTable,
  transactionsTable,
  type UserRole,
  usersTable,
  type UserStatus,
} from "$/db/schema";
import { APP_TZ } from "$/env";
import { AppError, isUniqueViolation } from "$/lib/errors";
import { normalizeEmail } from "$/lib/utils";
import { describeDevice, type DeviceKind } from "$/lib/utils/device";
import { addDays, today } from "$/lib/utils/period";
import type {
  AdminPermissionList,
  CreateUser,
  EditUser,
  ListSessionsQuery,
  ListUsersQuery,
} from "$/lib/validations/admin-validations";
import { and, count, desc, eq, gt, ilike, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import {
  adminPermissionsOf,
  isMaster,
  lacks,
  targetProblem,
} from "./admin-access-service";
import { authService } from "./auth-service";
import { coreAuthService } from "./core-auth-service";
import { userCacheService } from "./user-cache-service";
import { createUser, deleteUser } from "./user-service";
import {
  normalizeUsername,
  usernameService,
  validateUsername,
} from "./username-service";

// The only service that reads across users. It returns counts and profile
// fields, never anyone's amounts. Any admin sees the overview; everything
// else needs a permission the master admin granted (`#authorize`), and
// roles, grants and other admins' accounts are the master's alone.

const SIGNUP_DAYS = 30;
const PAGE_SIZE = 25;
const MASTER_ONLY = "Only the master admin can do that";
const NOTHING = "Nothing to change";
const EMAIL_TAKEN = "An account with this email already exists";

/** A user's sign-up day in the app's timezone, as "yyyy-MM-dd". The zone is
 * inlined (it's server config, not input) so SELECT and GROUP BY are the
 * same expression; as a bind parameter Postgres sees them as different. */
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

const findUserQuery = db
  .select(profileColumns)
  .from(usersTable)
  .where(eq(usersTable.id, p("id")))
  .limit(1)
  .prepare("admin_find_user");

const emailOwnerQuery = db
  .select({ id: usersTable.id })
  .from(usersTable)
  .where(eq(usersTable.email, p("email")))
  .prepare("admin_email_owner");

const sessionOwnerQuery = db
  .select({ userId: authsTable.userId, details: authsTable.details })
  .from(authsTable)
  .where(eq(authsTable.id, p("id")))
  .limit(1)
  .prepare("admin_session_owner");

/** A live session: active and not past its expiry. */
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

/** A session as the admin sees it: device worked out from the User-Agent,
 * and never the token (only whether it's the admin's own). */
const serializeSession = (
  { token, details, lastSeenAt, ...row }: SessionRow,
  ownToken: string | null,
) => ({
  ...row,
  ...describeDevice(details?.userAgent, details?.app),
  /** Last request, or sign-in when it hasn't been used since. */
  lastSeenAt: lastSeenAt ?? row.createdAt,
  current: token === ownToken,
});

/** Rows `{ key, n }` sorted by count, the rest folded into "Other". */
function tally(values: string[], top = 5) {
  const by = new Map<string, number>();
  for (const v of values)
    by.set(v || "Unknown", (by.get(v || "Unknown") ?? 0) + 1);
  const sorted = [...by].sort((a, b) => b[1] - a[1]);
  const rows = sorted.slice(0, top).map(([key, n]) => ({ key, n }));
  const rest = sorted.slice(top).reduce((n, [, c]) => n + c, 0);
  if (rest) rows.push({ key: "Other", n: rest });
  return rows;
}

/** `%q%` for ILIKE with the wildcards in `q` escaped; null for no search. */
const likeOf = (q?: string) => {
  const s = q?.trim();
  return s ? `%${s.replace(/[\\%_]/g, "\\$&")}%` : null;
};

/* ---------- the console's reads, prepared ---------- */

const userStatsQuery = db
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

const sessionStatsQuery = db
  .select({
    active: count(),
    activeUsers: sql<number>`count(distinct ${authsTable.userId})::int`,
  })
  .from(authsTable)
  .where(liveSession())
  .prepare("admin_session_stats");

const txnStatsQuery = db
  .select({
    total: count(),
    last7: count(
      sql`case when ${transactionsTable.createdAt} > ${p("weekAgo")} then 1 end`,
    ),
  })
  .from(transactionsTable)
  .prepare("admin_txn_stats");

const splitCountQuery = db
  .select({ total: count() })
  .from(splitsTable)
  .prepare("admin_split_count");

const signupsPerDayQuery = db
  .select({ date: signupDay, count: count() })
  .from(usersTable)
  .where(sql`${signupDay} >= ${p("from")}`)
  .groupBy(signupDay)
  .prepare("admin_signups_per_day");

const liveDevicesQuery = db
  .select({ details: authsTable.details })
  .from(authsTable)
  .where(liveSession())
  .prepare("admin_live_devices");

const signinsPerDayQuery = db
  .select({ date: signinDay, count: count() })
  .from(authsTable)
  .where(sql`${signinDay} >= ${p("from")}`)
  .groupBy(signinDay)
  .prepare("admin_signins_per_day");

/** Search (`q`), status (`s`) and role (`r`) filters, each shape its own statement. */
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

const userListQuery = variants((shape: string) =>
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

const userCountQuery = variants((shape: string) =>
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

/** A user's rows per table, for their detail page. */
const countOf = {
  transactions: countFor(transactionsTable, "transactions"),
  splits: countFor(splitsTable, "splits"),
  accounts: countFor(accountsTable, "accounts"),
  books: countFor(booksTable, "books"),
  people: countFor(peopleTable, "people"),
  passkeys: countFor(passkeysTable, "passkeys"),
};

const userFilesQuery = db
  .select({
    n: count(),
    bytes: sql<string>`coalesce(sum(${attachmentsTable.size}), 0)`,
  })
  .from(attachmentsTable)
  .where(eq(attachmentsTable.userId, p("userId")))
  .prepare("admin_user_files");

/** Live ones first, then the most recent ended ones. */
const userSessionsQuery = db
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

const userActionsQuery = db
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

const liveSessionsQuery = variants((shape: string) =>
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

const liveSessionCountQuery = variants((shape: string) =>
  db
    .select({ n: count() })
    .from(authsTable)
    .innerJoin(usersTable, eq(usersTable.id, authsTable.userId))
    .where(sessionFilter(shape))
    .prepare(`admin_live_session_count_${shape}`),
);

const activityQuery = db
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

const activityCountQuery = db
  .select({ n: count() })
  .from(adminActionsTable)
  .prepare("admin_activity_count");

const logAction = (
  adminId: number,
  action: AdminActionType,
  targetUserId: number | null,
  details?: Record<string, string | number>,
) =>
  db
    .insert(adminActionsTable)
    .values({ adminId, action, targetUserId, details: details ?? null })
    .execute()
    .catch(console.error);

/** Throws 400 when the admin acts on their own account here. */
function notSelf(admin: SelectUser, id: number, message: string) {
  if (id === admin.id) throw new AppError(400, message);
}

class AdminService {
  async #findUser(id: number) {
    const [row] = await findUserQuery.execute({ id });
    return row;
  }

  /** Checks `admin` may do `need` (a permission, or "master"); throws 403. */
  async #can(admin: SelectUser, need: AdminPermission | "master") {
    if (need === "master") {
      if (!isMaster(admin)) throw new AppError(403, MASTER_ONLY);
      return;
    }
    const missing = await lacks(admin, need);
    if (missing) throw new AppError(403, missing);
  }

  /** `#can`, then the target user, when the admin may act on them. */
  async #target(
    admin: SelectUser,
    need: AdminPermission | "master",
    targetId: number,
  ) {
    await this.#can(admin, need);
    const target = await this.#findUser(targetId);
    if (!target) throw new AppError(404, "User not found");
    const problem = targetProblem(admin, target);
    if (problem) throw new AppError(403, problem);
    return target;
  }

  /** The signed-in admin's own access, so the console shows only what works. */
  async access(admin: SelectUser) {
    return {
      master: isMaster(admin),
      permissions: await adminPermissionsOf(admin),
    };
  }

  async overview() {
    const now = new Date();
    const end = today();
    const from = addDays(end, -(SIGNUP_DAYS - 1));
    const weekAgo = new Date(now.getTime() - 7 * 86_400_000);

    const [[users], [sessions], [txns], [splits], perDay, live, signinsPerDay] =
      await Promise.all([
        userStatsQuery.execute({
          today: end,
          weekStart: addDays(end, -6),
          from,
        }),
        sessionStatsQuery.execute(),
        txnStatsQuery.execute({ weekAgo }),
        splitCountQuery.execute(),
        signupsPerDayQuery.execute({ from }),
        liveDevicesQuery.execute(),
        signinsPerDayQuery.execute({ from }),
      ]);

    const byDay = new Map(perDay.map((r) => [r.date, r.count]));
    const signinsByDay = new Map(signinsPerDay.map((r) => [r.date, r.count]));
    const signups = Array.from({ length: SIGNUP_DAYS }, (_, i) => {
      const date = addDays(from, i);
      return {
        date,
        count: byDay.get(date) ?? 0,
        signins: signinsByDay.get(date) ?? 0,
      };
    });

    const devices = live.map((r) =>
      describeDevice(r.details?.userAgent, r.details?.app),
    );
    const kinds: Record<DeviceKind, number> = {
      desktop: 0,
      mobile: 0,
      tablet: 0,
      unknown: 0,
    };
    for (const d of devices) kinds[d.kind]++;

    return {
      users: users!,
      sessions: sessions!,
      transactions: txns!,
      splits: splits!.total,
      signups,
      devices: {
        kinds,
        browsers: tally(devices.map((d) => d.browser)),
        os: tally(devices.map((d) => d.os)),
      },
    };
  }

  async users(admin: SelectUser, query: ListUsersQuery) {
    await this.#can(admin, "users.view");
    const page = query.page ?? 1;
    const like = likeOf(query.q);
    const shape = `${like ? "q" : ""}${query.status ? "s" : ""}${query.role ? "r" : ""}`;
    const args = {
      like,
      status: query.status,
      role: query.role,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    };
    const [rows, [total]] = await Promise.all([
      userListQuery(shape).execute(args),
      userCountQuery(shape).execute(args),
    ]);
    return { items: rows, total: total!.n, page, pageSize: PAGE_SIZE };
  }

  /** Skips REGISTRATION_ENABLED and the email code: the admin vouches. */
  async createUser(admin: SelectUser, body: CreateUser) {
    await this.#can(admin, body.role === "admin" ? "master" : "users.create");
    const email = normalizeEmail(body.email);
    const username = normalizeUsername(body.username);
    const invalid = validateUsername(username);
    if (invalid) throw new AppError(400, invalid);
    if (usernameService.isTaken(username))
      throw new AppError(409, "That username is taken");
    const [existing] = await emailOwnerQuery.execute({ email });
    if (existing) throw new AppError(409, EMAIL_TAKEN);
    try {
      const user = await createUser({
        name: body.name.trim(),
        email,
        username,
        password: body.password,
        role: body.role,
      });
      logAction(admin.id, "create_user", user.id, { role: user.role });
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        username: user.username,
        role: user.role,
        createdAt: user.createdAt,
      };
    } catch (e) {
      if (isUniqueViolation(e))
        throw new AppError(409, "That username or email is already taken");
      throw e;
    }
  }

  async user(me: SelectUser, id: number, token: string | null) {
    await this.#can(me, "users.view");
    const profile = await this.#findUser(id);
    if (!profile) throw new AppError(404, "User not found");
    const mine = await adminPermissionsOf(me);
    const userId = profile.id;
    const [
      transactions,
      splits,
      accounts,
      books,
      people,
      passkeys,
      [files],
      sessions,
      actions,
      grants,
    ] = await Promise.all([
      countOf.transactions.execute({ userId }).then(([r]) => r!.n),
      countOf.splits.execute({ userId }).then(([r]) => r!.n),
      countOf.accounts.execute({ userId }).then(([r]) => r!.n),
      countOf.books.execute({ userId }).then(([r]) => r!.n),
      countOf.people.execute({ userId }).then(([r]) => r!.n),
      countOf.passkeys.execute({ userId }).then(([r]) => r!.n),
      userFilesQuery.execute({ userId }),
      mine.includes("sessions.view")
        ? userSessionsQuery.execute({ userId })
        : [],
      mine.includes("activity.view")
        ? userActionsQuery.execute({ userId })
        : [],
      adminPermissionsOf(profile),
    ]);
    const now = new Date();
    const all = sessions.map((s) => ({
      ...serializeSession(s, token),
      live: s.state === "active" && s.expiresAt > now,
    }));
    return {
      ...profile,
      counts: {
        transactions,
        splits,
        accounts,
        books,
        people,
        passkeys,
        attachments: files!.n,
        storageBytes: Number(files!.bytes),
      },
      sessions: all.filter((s) => s.live),
      pastSessions: all.filter((s) => !s.live).slice(0, 15),
      actions,
      /** An admin's permissions (every one for the master). */
      permissions: grants,
      /** What the signed-in admin may do to this account. */
      canManage: targetProblem(me, profile) === null,
    };
  }

  /** Signs a user out everywhere; an admin doing it to themself keeps
   * `token` (this session). Returns the message. */
  async revokeAllSessions(admin: SelectUser, id: number, token: string | null) {
    const target = await this.#target(admin, "sessions.revoke", id);
    const keep = target.id === admin.id ? (token ?? undefined) : undefined;
    await coreAuthService.revokeAllForUser(target.id, keep);
    logAction(admin.id, "revoke_all_sessions", target.id);
    return keep
      ? "Signed out of your other devices"
      : `Signed @${target.username} out of every device`;
  }

  async sessions(
    admin: SelectUser,
    query: ListSessionsQuery,
    token: string | null,
  ) {
    await this.#can(admin, "sessions.view");
    const page = query.page ?? 1;
    const like = likeOf(query.q);
    const shape = like ? "q" : "all";
    const args = { like, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE };
    const [rows, [total]] = await Promise.all([
      liveSessionsQuery(shape).execute(args),
      liveSessionCountQuery(shape).execute(args),
    ]);
    return {
      items: rows.map(
        ({ userId, name, username, email, role, masterSince, ...s }) => ({
          ...serializeSession(s, token),
          user: { id: userId, name, username, email, role, masterSince },
        }),
      ),
      total: total!.n,
      page,
      pageSize: PAGE_SIZE,
    };
  }

  async revokeSession(admin: SelectUser, sessionId: number) {
    const ENDED = "That session has already ended";
    const [row] = await sessionOwnerQuery.execute({ id: sessionId });
    if (!row) throw new AppError(404, ENDED);
    await this.#target(admin, "sessions.revoke", row.userId);
    if (!(await coreAuthService.revokeSession(row.userId, sessionId)))
      throw new AppError(404, ENDED);
    const device = describeDevice(row.details?.userAgent).name;
    logAction(admin.id, "revoke_session", row.userId, { device });
    return `Signed out ${device}`;
  }

  async setRole(admin: SelectUser, id: number, role: UserRole) {
    notSelf(admin, id, "You can't change your own role");
    const before = await this.#target(admin, "master", id);
    if (before.role === role) return NOTHING;
    const row = await db.transaction(async (tx) => {
      // A former admin keeps no permissions to come back to.
      if (role === "user")
        await tx
          .delete(adminGrantsTable)
          .where(eq(adminGrantsTable.userId, id));
      const [r] = await tx
        .update(usersTable)
        .set({ role })
        .where(eq(usersTable.id, id))
        .returning();
      return r!;
    });
    userCacheService.set(row);
    logAction(admin.id, "change_role", row.id, { from: before.role, to: role });
    return role === "admin"
      ? `@${row.username} is now an admin`
      : `@${row.username} is no longer an admin`;
  }

  /** Suspending also signs them out everywhere. */
  async setStatus(admin: SelectUser, id: number, status: UserStatus) {
    notSelf(admin, id, "You can't suspend your own account");
    const before = await this.#target(admin, "users.suspend", id);
    if (before.status === status) return NOTHING;
    const suspend = status === "suspended";
    const [row] = await db
      .update(usersTable)
      .set({ status, suspendedAt: suspend ? new Date() : null })
      .where(eq(usersTable.id, id))
      .returning();
    userCacheService.set(row!);
    if (suspend) await coreAuthService.revokeAllForUser(row!.id);
    logAction(admin.id, suspend ? "suspend" : "reactivate", row!.id);
    return suspend
      ? `@${row!.username} is suspended and signed out everywhere`
      : `@${row!.username} can sign in again`;
  }

  async setPassword(admin: SelectUser, id: number, password: string) {
    notSelf(admin, id, "Change your own password in Settings");
    const target = await this.#target(admin, "users.password", id);
    await authService.setPassword(target.id, password);
    await coreAuthService.revokeAllForUser(target.id);
    logAction(admin.id, "reset_password", target.id);
    return `Password set for @${target.username}; they've been signed out`;
  }

  async activity(me: SelectUser, page = 1) {
    await this.#can(me, "activity.view");
    const [rows, [total]] = await Promise.all([
      activityQuery.execute({
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
      }),
      activityCountQuery.execute(),
    ]);
    return { items: rows, total: total!.n, page, pageSize: PAGE_SIZE };
  }

  async editUser(admin: SelectUser, id: number, body: EditUser) {
    const target = await this.#target(admin, "users.edit", id);
    const set: Partial<Pick<SelectUser, "name" | "email" | "username">> = {};
    if (body.name !== undefined) set.name = body.name.trim();
    if (body.email !== undefined) {
      const email = normalizeEmail(body.email);
      if (email !== target.email) {
        const [taken] = await emailOwnerQuery.execute({ email });
        if (taken) throw new AppError(409, EMAIL_TAKEN);
        set.email = email;
      }
    }
    if (body.username !== undefined) {
      const username = normalizeUsername(body.username);
      if (username !== target.username) {
        const invalid = validateUsername(username);
        if (invalid) throw new AppError(400, invalid);
        if (usernameService.isTaken(username))
          throw new AppError(409, "That username is taken");
        // An admin's rename doesn't start the user's 30-day wait.
        set.username = username;
      }
    }
    if (!Object.keys(set).length) return NOTHING;
    try {
      const [row] = await db
        .update(usersTable)
        .set(set)
        .where(eq(usersTable.id, target.id))
        .returning();
      userCacheService.set(row!);
      if (set.username)
        usernameService.set(row!.id, row!.username, target.username);
      logAction(admin.id, "edit_user", row!.id, {
        fields: Object.keys(set).join(", "),
      });
      return `Saved @${row!.username}`;
    } catch (e) {
      if (isUniqueViolation(e))
        throw new AppError(409, "That username or email is already taken");
      throw e;
    }
  }

  /** `confirm` must be the target's username. */
  async deleteUser(admin: SelectUser, id: number, confirm: string) {
    notSelf(admin, id, "Delete your own account from Settings");
    const target = await this.#target(admin, "users.delete", id);
    if (normalizeUsername(confirm) !== target.username)
      throw new AppError(400, `Type ${target.username} to confirm`);
    await deleteUser(target);
    // The target is gone, so the log keeps who it was.
    logAction(admin.id, "delete_user", null, {
      username: target.username,
      email: target.email,
    });
    return `Deleted @${target.username} and all their data`;
  }

  /** Replaces an admin's grants; returns the new list. */
  async setPermissions(
    admin: SelectUser,
    id: number,
    permissions: AdminPermissionList,
  ) {
    const target = await this.#target(admin, "master", id);
    if (target.role !== "admin")
      throw new AppError(400, "Make them an admin first");
    if (isMaster(target))
      throw new AppError(400, "The master admin has every permission");
    const next = [...new Set(permissions)];
    const before = await adminPermissionsOf(target);
    await db.transaction(async (tx) => {
      await tx
        .delete(adminGrantsTable)
        .where(eq(adminGrantsTable.userId, target.id));
      if (next.length)
        await tx.insert(adminGrantsTable).values(
          next.map((permission) => ({
            userId: target.id,
            permission,
            grantedBy: admin.id,
          })),
        );
    });
    const added = next.filter((x) => !before.includes(x));
    const removed = before.filter((x) => !next.includes(x));
    if (added.length || removed.length)
      logAction(admin.id, "change_permissions", target.id, {
        ...(added.length && { added: added.join(", ") }),
        ...(removed.length && { removed: removed.join(", ") }),
      });
    return { permissions: next, username: target.username };
  }

  async transferMaster(admin: SelectUser, id: number) {
    const target = await this.#target(admin, "master", id);
    if (target.id === admin.id)
      throw new AppError(400, "You're already the master admin");
    if (target.role !== "admin" || target.status !== "active")
      throw new AppError(400, "Only an active admin can become master");
    const [mine, theirs] = await db.transaction(async (tx) => {
      // Clear ours first: the unique index allows one master at a time.
      const [a] = await tx
        .update(usersTable)
        .set({ masterSince: null })
        .where(eq(usersTable.id, admin.id))
        .returning();
      const [b] = await tx
        .update(usersTable)
        .set({ masterSince: new Date() })
        .where(eq(usersTable.id, target.id))
        .returning();
      // The new master has everything; stored grants would only be noise.
      await tx
        .delete(adminGrantsTable)
        .where(eq(adminGrantsTable.userId, target.id));
      return [a!, b!];
    });
    userCacheService.set(mine);
    userCacheService.set(theirs);
    logAction(admin.id, "transfer_master", target.id);
    return `@${target.username} is now the master admin`;
  }
}

export const adminService = new AdminService();
