import { agentAccessLevels, agentKinds } from "$/db/schema";
import { tEnum } from "$/lib/utils/schema";
import { t } from "elysia";

const name = t.Optional(t.String({ minLength: 1, maxLength: 40 }));
const access = tEnum(agentAccessLevels);
// Days the grant lasts, counted from approval. Left out = 90, null = never.
const expiresInDays = t.Optional(
  t.Nullable(t.Integer({ minimum: 1, maximum: 365 })),
);

export const AskAccessSchema = t.Object({
  username: t.String({ minLength: 1, maxLength: 40 }),
  kind: tEnum(agentKinds),
  name,
  purpose: t.Optional(t.String({ maxLength: 200 })),
});
export const RedeemInviteSchema = t.Object({
  code: t.String({ minLength: 8, maxLength: 40 }),
});
export const InviteAgentSchema = t.Object({
  kind: tEnum(agentKinds),
  name,
  access,
  expiresInDays,
});
export const AgentAccessSchema = t.Object({ access, expiresInDays });
export const DecideSchema = t.Object({ answer: tEnum(["allow", "deny"]) });
export const WaitQuerySchema = t.Object({
  wait: t.Optional(t.Numeric({ minimum: 0, maximum: 25 })),
});

export type AskAccess = typeof AskAccessSchema.static;
export type InviteAgent = typeof InviteAgentSchema.static;
