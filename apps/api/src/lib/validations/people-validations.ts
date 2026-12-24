import { personRelations, splitModes } from "$/db/schema";
import { tEnum } from "$/lib/utils/schema";
import { t } from "elysia";

export const CreatePersonSchema = t.Object({
  name: t.String({ minLength: 1, maxLength: 60 }),
  phone: t.Optional(t.Nullable(t.String({ maxLength: 20 }))),
  email: t.Optional(t.Nullable(t.String({ maxLength: 254 }))),
  relation: tEnum(personRelations),
});
export const UpdatePersonSchema = t.Composite([
  t.Partial(CreatePersonSchema),
  /** How new bills this person adds are handled (tagged people only). */
  t.Object({ splitMode: t.Optional(tEnum(splitModes)) }),
]);
/** Exact @username (the @ is optional), and optionally how the bills they add
 * are handled, so adding someone sets both in one go. */
export const TagUsernameSchema = t.Object({
  username: t.String({ maxLength: 40 }),
  splitMode: t.Optional(tEnum(splitModes)),
});

export type CreatePerson = typeof CreatePersonSchema.static;
export type TagUsername = typeof TagUsernameSchema.static;
export type UpdatePerson = typeof UpdatePersonSchema.static;
