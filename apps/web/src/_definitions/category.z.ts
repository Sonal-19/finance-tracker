import type { CategoryInput } from "@/hooks/use-categories";
import type { TxnType } from "@/hooks/use-transactions";

import { zNameInput } from "./form-fields.z";

// Mirrors apps/api/src/lib/validations/category-validations.ts.

export type CategoryFormValues = {
  name: string;
  type: TxnType;
  icon: string;
  color: string;
};

export const zCategoryName = zNameInput(40);

/** Can it be saved? (The button stays disabled until then.) */
export const isCategoryReady = (v: CategoryFormValues) =>
  zCategoryName.safeParse(v.name).success;

/** Today's request body (the name is sent as typed). */
export const toCategoryPayload = (v: CategoryFormValues): CategoryInput => ({
  name: v.name,
  type: v.type,
  icon: v.icon,
  color: v.color,
});
