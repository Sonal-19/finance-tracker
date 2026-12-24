import { t } from "elysia";

export const RegisterPasskeySchema = t.Object({
  challengeId: t.String({ maxLength: 64 }),
  credential: t.Any(),
  title: t.Optional(t.String({ maxLength: 60 })),
});

export type RegisterPasskey = typeof RegisterPasskeySchema.static;
