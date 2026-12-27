import { db } from "$/db";
import { p } from "$/db/prepared";
import {
  type AgentAccess,
  type AgentKind,
  agentsTable as A,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import { AGENT_LABEL } from "$/lib/utils/agents";
import type {
  AskAccess,
  InviteAgent,
} from "$/lib/validations/agent-validations";
import { and, desc, eq, gt, or, sql } from "drizzle-orm";

import { agentApprovalService } from "./agent-approval-service";
import { statusOf } from "./agent-rules";
import {
  hashSecret,
  newInviteCode,
  newMatchCode,
  newToken,
  readInviteCode,
} from "./agent-secrets";
import { authService } from "./auth-service";
import { notificationService } from "./notification-service";
import { rateLimitService } from "./rate-limit-service";
import { deliver } from "./reminder-delivery";

const REQUEST_MS = 15 * 60_000;
const INVITE_MS = 24 * 3_600_000;
const HOUR = 3_600_000;
const DEFAULT_GRANT_DAYS = 90;

// Left out = the default, null = no expiry.
const daysOf = (v: number | null | undefined) =>
  v === undefined ? DEFAULT_GRANT_DAYS : v;
const grantEnd = (days: number | null) =>
  days === null ? null : new Date(Date.now() + days * 86_400_000);

const listQuery = db
  .select({
    id: A.id,
    kind: A.kind,
    name: A.name,
    purpose: A.purpose,
    state: A.state,
    access: A.access,
    matchCode: A.matchCode,
    grantDays: A.grantDays,
    expiresAt: A.expiresAt,
    decidedAt: A.decidedAt,
    lastUsedAt: A.lastUsedAt,
    createdAt: A.createdAt,
  })
  .from(A)
  .where(
    and(
      eq(A.userId, p("userId")),
      or(
        eq(A.state, "approved"),
        and(
          sql`${A.state} in ('pending', 'invited')`,
          gt(A.expiresAt, sql`now()`),
        ),
      ),
    ),
  )
  .orderBy(desc(A.id))
  .prepare("agent_list");

function nameOf(kind: AgentKind, name?: string) {
  if (kind !== "custom") return AGENT_LABEL[kind];
  const own = name?.trim();
  if (!own) throw new AppError(400, "Give the agent a name");
  return own;
}

function limit(key: string, max: number) {
  if (!rateLimitService.hit(key, max, HOUR))
    throw new AppError(429, "Too many requests. Try again later.");
}

const mine = (userId: number, id: number) =>
  and(eq(A.id, id), eq(A.userId, userId));

class AgentService {
  async request(body: AskAccess, ip: string) {
    limit(`agent-ask:${ip}`, 20);
    const name = nameOf(body.kind, body.name);
    const user = await authService.findByLogin(
      body.username.trim().replace(/^@/, ""),
    );
    if (!user || user.status === "suspended")
      throw new AppError(404, "There is no SpentOwl user with that username");
    limit(`agent-ask-user:${user.id}`, 10);
    const token = newToken();
    const matchCode = newMatchCode();
    const expiresAt = new Date(Date.now() + REQUEST_MS);
    const [row] = await db
      .insert(A)
      .values({
        userId: user.id,
        kind: body.kind,
        name,
        purpose: body.purpose?.trim() || null,
        state: "pending",
        matchCode,
        secretHash: hashSecret(token),
        expiresAt,
      })
      .returning({ id: A.id });
    await deliver({
      userId: user.id,
      kind: "agent",
      url: "/agents",
      dedupeKey: `agent-ask:${row!.id}`,
      title: `${name} wants to use your SpentOwl`,
      body: `Code ${matchCode}. Allow it only if you asked an agent to connect just now.`,
    });
    return { token, matchCode, status: "pending" as const, expiresAt };
  }

  async redeem(typed: string, ip: string) {
    limit(`agent-code:${ip}`, 20);
    const token = newToken();
    const [row] = await db
      .update(A)
      .set({
        state: "approved",
        secretHash: hashSecret(token),
        // The grant starts now, however long ago the invite was made.
        expiresAt: sql`case when ${A.grantDays} is null then null else now() + ${A.grantDays} * interval '1 day' end`,
        decidedAt: new Date(),
      })
      .where(
        and(
          eq(A.secretHash, hashSecret(readInviteCode(typed))),
          eq(A.state, "invited"),
          gt(A.expiresAt, new Date()),
        ),
      )
      .returning();
    if (!row)
      throw new AppError(
        400,
        "This code is wrong, already used or expired. Ask the user for a new one.",
      );
    await deliver({
      userId: row.userId,
      kind: "agent",
      url: "/agents",
      dedupeKey: `agent-joined:${row.id}`,
      title: `${row.name} is connected`,
      body: "It used the code you made. You can change or end its access any time.",
    });
    return {
      token,
      status: "approved" as const,
      name: row.name,
      access: row.access!,
    };
  }

  async invite(userId: number, body: InviteAgent) {
    limit(`agent-invite:${userId}`, 20);
    const code = newInviteCode();
    const expiresAt = new Date(Date.now() + INVITE_MS);
    await db.insert(A).values({
      userId,
      kind: body.kind,
      name: nameOf(body.kind, body.name),
      state: "invited",
      access: body.access,
      grantDays: daysOf(body.expiresInDays),
      secretHash: hashSecret(code),
      expiresAt,
    });
    return { code, expiresAt };
  }

  async list(userId: number) {
    const [rows, approvals] = await Promise.all([
      listQuery.execute({ userId }),
      agentApprovalService.waiting(userId),
    ]);
    const withState = (state: string) => rows.filter((r) => r.state === state);
    return {
      requests: withState("pending"),
      invites: withState("invited"),
      agents: withState("approved").filter((r) => statusOf(r) === "approved"),
      approvals,
    };
  }

  async answer(
    userId: number,
    id: number,
    access: AgentAccess | null,
    expiresInDays?: number | null,
  ) {
    const days = daysOf(expiresInDays);
    const [row] = await db
      .update(A)
      .set({
        state: access ? "approved" : "denied",
        access,
        grantDays: access ? days : null,
        expiresAt: access ? grantEnd(days) : null,
        decidedAt: new Date(),
      })
      .where(
        and(
          mine(userId, id),
          eq(A.state, "pending"),
          gt(A.expiresAt, new Date()),
        ),
      )
      .returning({ name: A.name });
    if (!row) throw new AppError(404, "This request isn't waiting any more");
    await notificationService.readByKey(userId, `agent-ask:${id}`);
    return row.name;
  }

  async setAccess(
    userId: number,
    id: number,
    access: AgentAccess,
    expiresInDays?: number | null,
  ) {
    const [row] = await db
      .update(A)
      .set({
        access,
        // Sending a length renews the grant from now; leaving it out keeps the old end.
        ...(expiresInDays !== undefined && {
          grantDays: expiresInDays,
          expiresAt: grantEnd(expiresInDays),
        }),
      })
      .where(and(mine(userId, id), eq(A.state, "approved")))
      .returning({ id: A.id });
    if (!row) throw new AppError(404, "Agent not found");
  }

  async end(userId: number, id: number) {
    const [row] = await db
      .update(A)
      .set({ state: "revoked", expiresAt: null })
      .where(and(mine(userId, id), sql`${A.state} in ('approved', 'invited')`))
      .returning({ id: A.id });
    if (!row) throw new AppError(404, "Agent not found");
  }
}

export const agentService = new AgentService();
