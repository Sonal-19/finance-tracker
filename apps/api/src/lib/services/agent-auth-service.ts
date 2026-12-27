import { db } from "$/db";
import { p } from "$/db/prepared";
import { agentsTable as A, type SelectAgent } from "$/db/schema";
import { AppError } from "$/lib/errors";
import { AGENT_ACCESS } from "$/lib/utils/agents";
import { and, eq, inArray, sql } from "drizzle-orm";

import { agentApprovalService } from "./agent-approval-service";
import { agentAction, mayAgent } from "./agent-rules";
import { hashSecret } from "./agent-secrets";
import { rateLimitService } from "./rate-limit-service";
import { userCacheService } from "./user-cache-service";

const IDLE_MS = 90 * 86_400_000;
const PER_MINUTE = 300;

const bySecretQuery = db
  .select()
  .from(A)
  .where(
    and(
      eq(A.secretHash, p("hash")),
      inArray(A.state, ["pending", "approved", "denied", "revoked"]),
    ),
  )
  .limit(1)
  .prepare("agent_by_secret");

const usedQuery = db
  .update(A)
  .set({ lastUsedAt: sql`now()` })
  .where(eq(A.id, p("id")))
  .prepare("agent_used");

export type AgentStatus = "pending" | "approved" | "denied" | "ended";

export function statusOf(
  a: Pick<
    SelectAgent,
    "state" | "expiresAt" | "lastUsedAt" | "decidedAt" | "createdAt"
  >,
): AgentStatus {
  if (a.state === "denied") return "denied";
  if (a.state === "pending")
    return a.expiresAt && a.expiresAt > new Date() ? "pending" : "ended";
  if (a.state !== "approved") return "ended";
  const seen = a.lastUsedAt ?? a.decidedAt ?? a.createdAt;
  return Date.now() - seen.getTime() < IDLE_MS ? "approved" : "ended";
}

const WHY: Record<Exclude<AgentStatus, "approved">, string> = {
  pending: "The user has not allowed you yet. Wait on GET /api/agent/status",
  denied: "The user said no to this request",
  ended: "This access has ended. Ask again at POST /api/agent/requests",
};

class AgentAuthService {
  async byToken(token: string) {
    const [row] = await bySecretQuery.execute({ hash: hashSecret(token) });
    if (!row)
      throw new AppError(401, "Unknown agent token. See GET /api/agent");
    return row;
  }

  async signedIn(token: string) {
    const agent = await this.byToken(token);
    const status = statusOf(agent);
    if (status !== "approved" || !agent.access)
      throw new AppError(
        status === "pending" ? 403 : 401,
        WHY[status === "approved" ? "ended" : status],
        { status },
      );
    if (!rateLimitService.hit(`agent:${agent.id}`, PER_MINUTE, 60_000))
      throw new AppError(429, "Too many requests. Wait a minute.");
    const user = await userCacheService.get(agent.userId);
    if (!user || user.status === "suspended")
      throw new AppError(401, "This account can't be used right now");
    if (Date.now() - (agent.lastUsedAt?.getTime() ?? 0) > 60_000)
      await usedQuery.execute({ id: agent.id });
    return { user, agent: { ...agent, access: agent.access } };
  }

  async authorize(token: string, request: Request, route: string) {
    const { user, agent } = await this.signedIn(token);
    const action = agentAction(request.method, route);
    if (!action)
      throw new AppError(
        403,
        "Agents can't use this. GET /api/agent lists what you can do.",
      );
    if (!mayAgent(agent.access, action))
      throw new AppError(
        403,
        `The user gave you "${AGENT_ACCESS[agent.access].label}" access, which doesn't allow this. They can change it in SpentOwl under Agents.`,
        { access: agent.access },
      );
    if (action === "delete" && agent.access === "ask") {
      const { pathname, search } = new URL(request.url);
      await agentApprovalService.spend(agent, pathname, search);
    }
    return { user, agent };
  }
}

export const agentAuthService = new AgentAuthService();
