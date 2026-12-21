import { t } from "elysia";

import { tColor, tIcon } from "./_common";

export const CreateSplitGroupSchema = t.Object({
  name: t.String({ minLength: 1, maxLength: 60 }),
  icon: tIcon,
  color: tColor,
  memberIds: t.Array(t.Integer({ minimum: 1 }), { maxItems: 100 }),
});
export const UpdateSplitGroupSchema = t.Partial(CreateSplitGroupSchema);

export type CreateSplitGroup = typeof CreateSplitGroupSchema.static;
export type UpdateSplitGroup = typeof UpdateSplitGroupSchema.static;
