import { txnTypes } from "$/db/schema";
import { tEnum } from "$/lib/utils/schema";
import { t } from "elysia";

import { tColor, tIcon, tId } from "./_common";

const name = t.String({ minLength: 1, maxLength: 40 });

export const CreateCategorySchema = t.Object({
  name,
  type: tEnum(txnTypes),
  icon: tIcon,
  color: tColor,
});
export const UpdateCategorySchema = t.Object({
  name: t.Optional(name),
  icon: t.Optional(tIcon),
  color: t.Optional(tColor),
});
export const DeleteCategoryQuerySchema = t.Object({
  reassignTo: t.Optional(tId),
});

export type CreateCategory = typeof CreateCategorySchema.static;
export type UpdateCategory = typeof UpdateCategorySchema.static;
