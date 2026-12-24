import { type SelectUser } from "$/db/schema";
import { AppError } from "$/lib/errors";
import { describeDevice } from "$/lib/utils/device";
import type { ListSessionsQuery } from "$/lib/validations/admin-validations";

import { likeOf, logAction, mustCan, PAGE_SIZE, targetOf } from "./admin-guard";
import {
  liveSessionCountQuery,
  liveSessionsQuery,
  serializeSession,
  sessionOwnerQuery,
} from "./admin-queries";
import { coreAuthService } from "./core-auth-service";

class AdminSessionService {
  async sessions(
    admin: SelectUser,
    query: ListSessionsQuery,
    token: string | null,
  ) {
    await mustCan(admin, "sessions.view");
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
    await targetOf(admin, "sessions.revoke", row.userId);
    if (!(await coreAuthService.revokeSession(row.userId, sessionId)))
      throw new AppError(404, ENDED);
    const device = describeDevice(row.details?.userAgent).name;
    logAction(admin.id, "revoke_session", row.userId, { device });
    return `Signed out ${device}`;
  }

  async revokeAllSessions(admin: SelectUser, id: number, token: string | null) {
    const target = await targetOf(admin, "sessions.revoke", id);
    const keep = target.id === admin.id ? (token ?? undefined) : undefined;
    await coreAuthService.revokeAllForUser(target.id, keep);
    logAction(admin.id, "revoke_all_sessions", target.id);
    return keep
      ? "Signed out of your other devices"
      : `Signed @${target.username} out of every device`;
  }
}

export const adminSessionService = new AdminSessionService();
