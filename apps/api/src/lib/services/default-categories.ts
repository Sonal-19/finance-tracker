import type { DB, TX } from "$/db";
import { DEFAULT_CATEGORIES } from "$/lib/utils/defaults";

export { DEFAULT_CATEGORIES };

import { categoriesTable, type InsertCategory } from "$/db/schema";

export function defaultCategoryRows(userId: number): InsertCategory[] {
  return (["credit", "debit"] as const).flatMap((type) =>
    DEFAULT_CATEGORIES[type].map((c) => ({
      ...c,
      type,
      userId,
      origin: "system" as const,
    })),
  );
}

export async function seedDefaultCategories(tx: DB | TX, userId: number) {
  return tx
    .insert(categoriesTable)
    .values(defaultCategoryRows(userId))
    .returning();
}
