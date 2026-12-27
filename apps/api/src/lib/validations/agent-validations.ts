import { agentAccessLevels, agentKinds } from "$/db/schema";
import { tEnum } from "$/lib/utils/schema";
import { t } from "elysia";

const name = t.Optional(t.String({ minLength: 1, maxLength: 40 }));
const access = tEnum(agentAccessLevels);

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
});
export const AgentAccessSchema = t.Object({ access });
export const DecideSchema = t.Object({ answer: tEnum(["allow", "deny"]) });
export const WaitQuerySchema = t.Object({
  wait: t.Optional(t.Numeric({ minimum: 0, maximum: 25 })),
});

export type AskAccess = typeof AskAccessSchema.static;
export type InviteAgent = typeof InviteAgentSchema.static;
