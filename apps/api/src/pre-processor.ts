import { IS_PROD, SESSION_DAYS } from "$/env";
import { AppError } from "$/lib/errors";
import { agentActivityService } from "$/lib/services/agent-activity-service";
import { agentAuthService } from "$/lib/services/agent-auth-service";
import { agentAction, agentNeedsClientId } from "$/lib/services/agent-rules";
import { AGENT_TOKEN_PREFIX } from "$/lib/services/agent-secrets";
import { coreAuthService } from "$/lib/services/core-auth-service";
import { userCacheService } from "$/lib/services/user-cache-service";
import Elysia from "elysia";

const NOBODY = { auth: { user: null, token: null, agent: null } };

export const authProcessor = new Elysia({ name: "auth_processor" }).derive(
  { as: "global" },
  async ({ cookie: { token }, headers, request, route }) => {
    const authHeader = headers.authorization;
    const headerToken = authHeader?.startsWith("Bearer ")
      ? authHeader.substring(7)
      : undefined;
    // Before the cookie: an agent in the user's own browser must not act as the user.
    if (headerToken?.startsWith(AGENT_TOKEN_PREFIX)) {
      const { user, agent } = await agentAuthService.authorize(
        headerToken,
        request,
        route,
      );
      return { auth: { user, token: headerToken, agent } };
    }
    const tokenValue = token?.value || headerToken;

    if (!tokenValue || typeof tokenValue !== "string") {
      return NOBODY;
    }

    try {
      const userId = coreAuthService.validateToken(tokenValue);
      if (!userId) return NOBODY;

      const user = await userCacheService.get(userId);
      if (!user || user.status === "suspended") return NOBODY;

      const newExpiry = coreAuthService.extendToken(tokenValue);
      if (newExpiry)
        token?.set({
          value: tokenValue,
          path: "/",
          secure: IS_PROD,
          httpOnly: true,
          sameSite: "lax",
          expires: newExpiry,
          maxAge: SESSION_DAYS * 24 * 60 * 60,
        });

      return { auth: { user, token: tokenValue, agent: null } };
    } catch (error) {
      console.error("auth middleware", error);
      return NOBODY;
    }
  },
);

export const protectedUser = new Elysia({ name: "protected_user" })
  .use(authProcessor)
  .onBeforeHandle({ as: "scoped" }, ({ auth, status }) => {
    if (!auth?.user) {
      return status(401, {
        success: false,
        message: "You must be logged in to access this route",
      });
    }
  })
  .onBeforeHandle({ as: "scoped" }, ({ auth, request, route, body }) => {
    if (!auth?.agent || !agentNeedsClientId(request.method, route)) return;
    if (!(body as { clientId?: string } | null)?.clientId)
      throw new AppError(
        400,
        "Send a new uuid as clientId, so a retry never adds this twice",
      );
  })
  .onAfterResponse({ as: "scoped" }, ({ auth, request, route, set }) => {
    if (!auth?.agent) return;
    const action = agentAction(request.method, route);
    if (action && action !== "read")
      void agentActivityService.record(
        auth.agent,
        action === "delete" ? "delete" : action === "add" ? "add" : "change",
        request,
        Number(set.status ?? 200),
      );
  })
  .derive({ as: "scoped" }, ({ auth, status }) => {
    if (!auth?.user) {
      return status(401, {
        success: false,
        message: "You must be logged in to access this route",
      });
    }
    return { user: auth.user, token: auth.token, agent: auth.agent };
  });

export const protectedAdmin = new Elysia({ name: "protected_admin" })
  .use(authProcessor)
  .onBeforeHandle({ as: "scoped" }, ({ auth, status }) => {
    if (auth?.user?.role !== "admin") {
      return status(404, { success: false, message: "Not found" });
    }
  })
  .derive({ as: "scoped" }, ({ auth, status }) => {
    if (auth?.user?.role !== "admin") {
      return status(404, { success: false, message: "Not found" });
    }
    return { user: auth.user, token: auth.token };
  });
