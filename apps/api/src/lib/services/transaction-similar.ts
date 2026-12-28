import { db } from "$/db";
import {
  agentsTable,
  categoriesTable,
  transactionsTable as T,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import { amountOf } from "$/lib/utils/money";
import { and, desc, eq } from "drizzle-orm";

// Same type, amount and day: what a double send or a second import of one statement looks like.
export async function assertNotSimilar(
  userId: number,
  txn: { type: "debit" | "credit"; amount: number; date: string },
) {
  const rows = await db
    .select({
      id: T.id,
      date: T.date,
      amount: T.amount,
      note: T.note,
      category: categoriesTable.name,
      addedBy: agentsTable.name,
    })
    .from(T)
    .innerJoin(categoriesTable, eq(categoriesTable.id, T.categoryId))
    .leftJoin(agentsTable, eq(agentsTable.id, T.agentId))
    .where(
      and(
        eq(T.userId, userId),
        eq(T.type, txn.type),
        eq(T.amount, txn.amount),
        eq(T.date, txn.date),
      ),
    )
    .orderBy(desc(T.id))
    .limit(3);
  if (!rows.length) return;
  throw new AppError(
    409,
    "A transaction with the same type, amount and date already exists. If this is a different one, send the same request again with confirmSimilar: true.",
    {
      similar: rows.map((r) => ({ ...r, amount: amountOf(r.amount) })),
    },
  );
}
