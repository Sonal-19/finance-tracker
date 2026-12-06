import { t } from "elysia";
import { personRelations } from "$/db/schema";
import { tEnum } from "$/lib/utils/schema";

export const CreatePersonSchema = t.Object({
  name: t.String({ minLength: 1, maxLength: 60 }),
  phone: t.Optional(t.Nullable(t.String({ maxLength: 20 }))),
  email: t.Optional(t.Nullable(t.String({ maxLength: 254 }))),
  relation: tEnum(personRelations),
});
export const UpdatePersonSchema = t.Partial(CreatePersonSchema);
/** Exact @username (the @ is optional). */
export const TagUsernameSchema = t.Object({
  username: t.String({ maxLength: 40 }),
});

export type CreatePerson = typeof CreatePersonSchema.static;
export type UpdatePerson = typeof UpdatePersonSchema.static;
