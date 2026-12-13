import { and, eq, sql } from "drizzle-orm";
import { db } from "$/db";
import { clientColumns, p } from "$/db/prepared";
import {
  categoriesTable,
  recurringRulesTable,
  type TxnType,
  transactionsTable,
} from "$/db/schema";
import { AppError, unique } from "$/lib/errors";
import type {
  CreateCategory,
  UpdateCategory,
} from "$/lib/validations/category-validations";

const DUPLICATE = "A category with this name already exists";

const listQuery = db.query.categoriesTable
  .findMany({
    where: { userId: p("userId") },
    columns: {
      id: true,
      name: true,
      type: true,
      icon: true,
      color: true,
      origin: true,
    },
    extras: {
      txnCount: (c) =>
        sql<number>`(select count(*)::int from ${transactionsTable} where ${transactionsTable.categoryId} = ${c.id})`,
    },
    orderBy: { type: "asc", id: "asc" },
  })
  .prepare("category_list");

const findQuery = db.query.categoriesTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("category_find");

const usageQuery = db
  .select({
    used: sql<number>`(select count(*)::int from ${transactionsTable} where ${transactionsTable.categoryId} = ${p("id")})
      + (select count(*)::int from ${recurringRulesTable} where ${recurringRulesTable.categoryId} = ${p("id")})`,
  })
  .from(sql`(select 1) as one`)
  .prepare("category_usage");

const owned = (userId: number, id: number) =>
  and(eq(categoriesTable.id, id), eq(categoriesTable.userId, userId));

const ownedDebitQuery = db.query.categoriesTable
  .findFirst({ where: { id: p("id"), userId: p("userId"), type: "debit" } })
  .prepare("category_owned_debit");

class CategoryService {
  /** The user's expense category, if it is one. */
  ownedDebit(userId: number, id: number) {
    return ownedDebitQuery.execute({ id, userId });
  }

  /** The user's category, and of the transaction's type. */
  async ofType(userId: number, id: number, type: TxnType) {
    const cat = await findQuery.execute({ id, userId });
    if (!cat) return { ok: false as const, message: "Category not found" };
    if (cat.type !== type)
      return {
        ok: false as const,
        message: `"${cat.name}" is an ${cat.type === "credit" ? "income" : "expense"} category`,
      };
    return { ok: true as const, category: cat };
  }

  list(userId: number) {
    return listQuery.execute({ userId });
  }

  async create(userId: number, body: CreateCategory) {
    const [row] = await unique(
      () =>
        db
          .insert(categoriesTable)
          .values({ ...body, name: body.name.trim(), userId })
          .returning(clientColumns(categoriesTable)),
      DUPLICATE,
    );
    return { ...row!, txnCount: 0 };
  }

  async update(userId: number, id: number, body: UpdateCategory) {
    const [row] = await unique(
      () =>
        db
          .update(categoriesTable)
          .set({ ...body, ...(body.name && { name: body.name.trim() }) })
          .where(owned(userId, id))
          .returning(clientColumns(categoriesTable)),
      DUPLICATE,
    );
    if (!row) throw new AppError(404, "Category not found");
    return row;
  }

  /** A category in use needs `reassignTo` (same type); its rows move there first. */
  async remove(userId: number, id: number, reassignTo?: number) {
    const cat = await findQuery.execute({ id, userId });
    if (!cat) throw new AppError(404, "Category not found");

    const [{ used } = { used: 0 }] = await usageQuery.execute({ id });
    if (!used) {
      await db.delete(categoriesTable).where(eq(categoriesTable.id, id));
      return;
    }
    if (!reassignTo)
      throw new AppError(
        409,
        `This category is used by ${used} records. Choose another category to move them to.`,
      );

    const target = await findQuery.execute({ id: reassignTo, userId });
    if (!target || target.id === id || target.type !== cat.type)
      throw new AppError(400, "Pick a different category of the same type");

    await db.transaction(async (tx) => {
      await tx
        .update(transactionsTable)
        .set({ categoryId: target.id })
        .where(eq(transactionsTable.categoryId, id));
      await tx
        .update(recurringRulesTable)
        .set({ categoryId: target.id })
        .where(eq(recurringRulesTable.categoryId, id));
      await tx.delete(categoriesTable).where(eq(categoriesTable.id, id));
    });
  }
}

export const categoryService = new CategoryService();
