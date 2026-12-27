import { db } from "$/db";
import { p } from "$/db/prepared";
import {
  agentApprovalsTable as P,
  agentsTable as A,
  type SelectAgent,
  type SelectAgentApproval,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import { and, desc, eq, gt, sql } from "drizzle-orm";

import { describeDelete } from "./agent-describe";
import { notificationService } from "./notification-service";
import { deliver } from "./reminder-delivery";

const APPROVAL_MS = 24 * 3_600_000;
const MAX_WAITING = 20;

const live = gt(P.expiresAt, sql`now()`);

const latestQuery = db
  .select()
  .from(P)
  .where(and(eq(P.agentId, p("agentId")), eq(P.target, p("target")), live))
  .orderBy(desc(P.id))
  .limit(1)
  .prepare("agent_approval_latest");

const spendQuery = db
  .update(P)
  .set({ state: "used" })
  .where(and(eq(P.id, p("id")), eq(P.state, "approved")))
  .returning({ id: P.id })
  .prepare("agent_approval_spend");

const byIdQuery = db
  .select()
  .from(P)
  .where(and(eq(P.id, p("id")), eq(P.agentId, p("agentId"))))
  .limit(1)
  .prepare("agent_approval_by_id");

const waitingQuery = db
  .select({
    id: P.id,
    summary: P.summary,
    createdAt: P.createdAt,
    agent: { id: A.id, kind: A.kind, name: A.name },
  })
  .from(P)
  .innerJoin(A, eq(A.id, P.agentId))
  .where(
    and(
      eq(P.userId, p("userId")),
      eq(P.state, "pending"),
      eq(A.state, "approved"),
      live,
    ),
  )
  .orderBy(desc(P.id))
  .prepare("agent_approvals_waiting");

const forAgent = (a: SelectAgentApproval) => ({
  approvalId: a.id,
  status:
    a.state === "pending" && a.expiresAt < new Date() ? "expired" : a.state,
  deletes: a.summary,
});

class AgentApprovalService {
  // Lets one DELETE through if the user allowed exactly this one, else asks them.
  async spend(agent: SelectAgent, path: string, search: string) {
    const target = path + search;
    const [last] = await latestQuery.execute({ agentId: agent.id, target });
    if (last?.state === "approved") {
      const [spent] = await spendQuery.execute({ id: last.id });
      if (spent) return;
    }
    if (last?.state === "denied")
      throw new AppError(
        403,
        "The user said no to deleting this. Don't ask again today.",
        forAgent(last),
      );
    const waiting =
      last?.state === "pending" ? last : await this.#ask(agent, path, target);
    throw new AppError(
      403,
      `Not deleted yet: the user was asked. Wait on GET /api/agent/approvals/${waiting.id}?wait=25, and send this same request again once its status is "approved".`,
      forAgent(waiting),
    );
  }

  async #ask(agent: SelectAgent, path: string, target: string) {
    const summary = await describeDelete(agent.userId, path);
    const open = await waitingQuery.execute({ userId: agent.userId });
    if (open.length >= MAX_WAITING)
      throw new AppError(
        429,
        "Too many deletes already wait for the user's answer",
      );
    const [row] = await db
      .insert(P)
      .values({
        userId: agent.userId,
        agentId: agent.id,
        target,
        summary,
        expiresAt: new Date(Date.now() + APPROVAL_MS),
      })
      .returning();
    await deliver({
      userId: agent.userId,
      kind: "agent",
      url: "/agents",
      dedupeKey: `agent-delete:${row!.id}`,
      title: `${agent.name} wants to delete something`,
      body: `Delete ${summary}? Nothing is deleted until you allow it.`,
    });
    return row!;
  }

  waiting(userId: number) {
    return waitingQuery.execute({ userId });
  }

  async status(agentId: number, id: number) {
    const [row] = await byIdQuery.execute({ agentId, id });
    if (!row) throw new AppError(404, "Approval not found");
    return forAgent(row);
  }

  async decide(userId: number, id: number, answer: "allow" | "deny") {
    const [row] = await db
      .update(P)
      .set({
        state: answer === "allow" ? "approved" : "denied",
        decidedAt: new Date(),
      })
      .where(
        and(eq(P.id, id), eq(P.userId, userId), eq(P.state, "pending"), live),
      )
      .returning({ id: P.id });
    if (!row) throw new AppError(404, "This request isn't waiting any more");
    await notificationService.readByKey(userId, `agent-delete:${id}`);
  }
}

export const agentApprovalService = new AgentApprovalService();
