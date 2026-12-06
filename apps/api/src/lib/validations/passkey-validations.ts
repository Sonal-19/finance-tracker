import { t } from "elysia";

export const RegisterPasskeySchema = t.Object({
  challengeId: t.String({ maxLength: 64 }),
  // Opaque WebAuthn payload: the library does the real validation.
  credential: t.Any(),
  title: t.Optional(t.String({ maxLength: 60 })),
});

export type RegisterPasskey = typeof RegisterPasskeySchema.static;
