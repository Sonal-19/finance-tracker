import { AppError } from "$/lib/errors";
import { agentActivityService } from "$/lib/services/agent-activity-service";
import { agentApprovalService } from "$/lib/services/agent-approval-service";
import { agentAuthService } from "$/lib/services/agent-auth-service";
import { agentGuide, type AgentRoute } from "$/lib/services/agent-guide";
import { agentOverview } from "$/lib/services/agent-overview";
import { statusOf } from "$/lib/services/agent-rules";
import { AGENT_TOKEN_PREFIX } from "$/lib/services/agent-secrets";
import { agentService } from "$/lib/services/agent-service";
import { clientIp } from "$/lib/services/rate-limit-service";
import { ok } from "$/lib/utils";
import { IdParams } from "$/lib/validations/_common";
import {
  AgentAccessSchema,
  AskAccessSchema,
  DecideSchema,
  InviteAgentSchema,
  RedeemInviteSchema,
  WaitQuerySchema,
} from "$/lib/validations/agent-validations";
import { protectedUser } from "$/pre-processor";
import Elysia from "elysia";

function tokenOf(headers: Record<string, string | undefined>) {
  const token = headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token?.startsWith(AGENT_TOKEN_PREFIX))
    throw new AppError(
      401,
      "Send your token as Authorization: Bearer fta_... See GET /api/agent",
    );
  return token;
}

async function whilePending<T extends { status: string }>(
  read: () => Promise<T>,
  seconds = 0,
) {
  const until = Date.now() + seconds * 1000;
  let now = await read();
  while (now.status === "pending" && Date.now() < until) {
    await Bun.sleep(1000);
    now = await read();
  }
  return now;
}

// For agents. Must stay first in the router: after `authController`, `authProcessor` refuses a waiting token.
export const agentController = (routes: () => AgentRoute[]) =>
  new Elysia({ name: "agent_controller", prefix: "/agent" })
    .derive(({ request, server }) => ({ ip: clientIp(request, server) }))
    .get("/", ({ set }) => {
      set.headers["Content-Type"] = "text/markdown; charset=utf-8";
      return agentGuide(routes());
    })
    .post(
      "/requests",
      async ({ body, ip }) =>
        ok(
          await agentService.request(body, ip),
          "The user was asked. Tell them the matchCode and wait on GET /api/agent/status?wait=25",
        ),
      { body: AskAccessSchema },
    )
    .post(
      "/redeem",
      async ({ body, ip }) =>
        ok(
          await agentService.redeem(body.code, ip),
          "You are in. Start with GET /api/agent/overview",
        ),
      { body: RedeemInviteSchema },
    )
    .get(
      "/status",
      async ({ headers, query }) => {
        const token = tokenOf(headers);
        return ok(
          await whilePending(async () => {
            const a = await agentAuthService.byToken(token);
            return {
              status: statusOf(a),
              name: a.name,
              access: a.access,
              expiresAt: a.expiresAt,
              matchCode: a.matchCode,
            };
          }, query.wait),
        );
      },
      { query: WaitQuerySchema },
    )
    .get("/overview", async ({ headers }) => {
      const { user, agent } = await agentAuthService.signedIn(tokenOf(headers));
      return ok(await agentOverview(user, agent));
    })
    .get(
      "/approvals/:id",
      async ({ headers, params, query }) => {
        const { agent } = await agentAuthService.signedIn(tokenOf(headers));
        return ok(
          await whilePending(
            () => agentApprovalService.status(agent.id, params.id),
            query.wait,
          ),
        );
      },
      { params: IdParams, query: WaitQuerySchema },
    );

// For the user, who allows and ends agents.
export const agentsController = new Elysia({
  name: "agents_controller",
  prefix: "/agents",
})
  .use(protectedUser)
  .get("/", async ({ user }) => ok(await agentService.list(user.id)))
  .post(
    "/invites",
    async ({ user, body }) =>
      ok(await agentService.invite(user.id, body), "Code ready"),
    { body: InviteAgentSchema },
  )
  .post(
    "/:id/approve",
    async ({ user, params, body }) => {
      const name = await agentService.answer(
        user.id,
        params.id,
        body.access,
        body.expiresInDays,
      );
      return ok(null, `${name} can use your SpentOwl now`);
    },
    { params: IdParams, body: AgentAccessSchema },
  )
  .post(
    "/:id/deny",
    async ({ user, params }) => {
      await agentService.answer(user.id, params.id, null);
      return ok(null, "Request refused");
    },
    { params: IdParams },
  )
  .get(
    "/:id/activity",
    async ({ user, params }) =>
      ok(await agentActivityService.list(user.id, params.id)),
    { params: IdParams },
  )
  .patch(
    "/:id",
    async ({ user, params, body }) => {
      await agentService.setAccess(
        user.id,
        params.id,
        body.access,
        body.expiresInDays,
      );
      return ok(null, "Access changed");
    },
    { params: IdParams, body: AgentAccessSchema },
  )
  .delete(
    "/:id",
    async ({ user, params }) => {
      await agentService.end(user.id, params.id);
      return ok(null, "Access ended");
    },
    { params: IdParams },
  )
  .post(
    "/approvals/:id",
    async ({ user, params, body }) => {
      await agentApprovalService.decide(user.id, params.id, body.answer);
      return ok(
        null,
        body.answer === "allow"
          ? "Allowed. The agent can delete it now"
          : "Refused. Nothing is deleted",
      );
    },
    { params: IdParams, body: DecideSchema },
  );
