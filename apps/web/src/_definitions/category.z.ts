import type { CategoryInput } from "@/hooks/use-categories";
import type { TxnType } from "@/hooks/use-transactions";

import { zNameInput } from "./form-fields.z";

export type CategoryFormValues = {
  name: string;
  type: TxnType;
  icon: string;
  color: string;
};

export const zCategoryName = zNameInput(40);

export const isCategoryReady = (v: CategoryFormValues) =>
  zCategoryName.safeParse(v.name).success;

export const toCategoryPayload = (v: CategoryFormValues): CategoryInput => ({
  name: v.name,
  type: v.type,
  icon: v.icon,
  color: v.color,
});
