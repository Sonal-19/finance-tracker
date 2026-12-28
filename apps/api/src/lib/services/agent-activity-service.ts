import { db } from "$/db";
import {
  type AgentActivityAction,
  agentActivityTable as L,
  agentsTable as A,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import { and, desc, eq, lt, sql } from "drizzle-orm";

const KEEP_DAYS = 90;
const PAGE = 100;

class AgentActivityService {
  // Never fails the request it describes.
  record(
    agent: { id: number; userId: number },
    action: AgentActivityAction,
    request: Request,
    status: number,
  ) {
    return db
      .insert(L)
      .values({
        userId: agent.userId,
        agentId: agent.id,
        action,
        method: request.method,
        path: new URL(request.url).pathname,
        status,
      })
      .catch((e) => console.error("agent activity", e));
  }

  async recent(agent: { id: number; userId: number }, limit = 8) {
    return db
      .select({
        action: L.action,
        method: L.method,
        path: L.path,
        status: L.status,
        createdAt: L.createdAt,
      })
      .from(L)
      .where(and(eq(L.agentId, agent.id), eq(L.userId, agent.userId)))
      .orderBy(desc(L.id))
      .limit(limit);
  }

  async list(userId: number, agentId: number) {
    const [agent] = await db
      .select({ id: A.id, name: A.name })
      .from(A)
      .where(and(eq(A.id, agentId), eq(A.userId, userId)));
    if (!agent) throw new AppError(404, "Agent not found");
    await db
      .delete(L)
      .where(
        and(
          eq(L.agentId, agentId),
          lt(L.createdAt, sql`now() - ${KEEP_DAYS} * interval '1 day'`),
        ),
      );
    const items = await db
      .select({
        id: L.id,
        action: L.action,
        method: L.method,
        path: L.path,
        status: L.status,
        createdAt: L.createdAt,
      })
      .from(L)
      .where(and(eq(L.agentId, agentId), eq(L.userId, userId)))
      .orderBy(desc(L.id))
      .limit(PAGE);
    return { agent: agent.name, keptDays: KEEP_DAYS, items };
  }
}

export const agentActivityService = new AgentActivityService();
