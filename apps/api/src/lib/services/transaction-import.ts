import { db } from "$/db";
import { transactionsTable as T } from "$/db/schema";
import { AppError } from "$/lib/errors";
import { amountOf } from "$/lib/utils/money";
import type { ImportBody } from "$/lib/validations/import-validations";
import { and, desc, eq, inArray, sql } from "drizzle-orm";

import { categoryService } from "./category-service";
import { clientIdOf, text } from "./transaction-import-id";
import { transactionService } from "./transaction-service";

type Status = "new" | "added" | "duplicate" | "similar" | "invalid" | "failed";
type Line = {
  index: number;
  status: Status;
  clientId: string;
  categoryId: number | null;
  reason?: string;
  similar?: { id: number; note: string | null }[];
  transactionId?: number;
};

async function inspect(userId: number, body: ImportBody): Promise<Line[]> {
  const seen = new Map<string, number>();
  const lines: Line[] = body.rows.map((row, index) => {
    const base = `${row.date}|${row.type}|${row.amount}|${text(row.description)}`;
    const repeat = seen.get(base) ?? 0;
    seen.set(base, repeat + 1);
    return {
      index,
      status: "new",
      clientId: clientIdOf(userId, row, repeat),
      categoryId: row.categoryId ?? null,
    };
  });

  const [known, near, past] = await Promise.all([
    db
      .select({ clientId: T.clientId })
      .from(T)
      .where(
        and(
          eq(T.userId, userId),
          inArray(
            T.clientId,
            lines.map((l) => l.clientId),
          ),
        ),
      ),
    db
      .select({
        id: T.id,
        note: T.note,
        date: T.date,
        type: T.type,
        amount: T.amount,
      })
      .from(T)
      .where(
        and(
          eq(T.userId, userId),
          inArray(T.date, [...new Set(body.rows.map((r) => r.date))]),
        ),
      ),
    // What each description was filed under before.
    db
      .selectDistinctOn([T.note, T.type], {
        note: T.note,
        type: T.type,
        categoryId: T.categoryId,
      })
      .from(T)
      .where(
        and(
          eq(T.userId, userId),
          inArray(sql`lower(${T.note})`, [
            ...new Set(body.rows.map((r) => text(r.description))),
          ]),
        ),
      )
      .orderBy(T.note, T.type, desc(T.id)),
  ]);
  const done = new Set(known.map((k) => k.clientId));
  const guess = new Map(
    past.map((p) => [`${p.type}|${text(p.note ?? "")}`, p.categoryId]),
  );

  for (const line of lines) {
    const row = body.rows[line.index]!;
    if (done.has(line.clientId)) {
      line.status = "duplicate";
      line.reason = "Already imported";
      continue;
    }
    line.categoryId ??=
      guess.get(`${row.type}|${text(row.description)}`) ?? null;
    if (!line.categoryId) {
      line.status = "invalid";
      line.reason = "No category: send categoryId for this line";
      continue;
    }
    const cat = await categoryService.ofType(userId, line.categoryId, row.type);
    if (!cat.ok) {
      line.status = "invalid";
      line.reason = cat.message;
      continue;
    }
    const like = near.filter(
      (n) =>
        n.date === row.date &&
        n.type === row.type &&
        amountOf(n.amount) === row.amount,
    );
    if (like.length) {
      line.status = "similar";
      line.reason = "Same type, amount and date as an entry you already have";
      line.similar = like.slice(0, 3).map(({ id, note }) => ({ id, note }));
    }
  }
  return lines;
}

const count = (lines: Line[], status: Status) =>
  lines.filter((l) => l.status === status).length;

function report(lines: Line[], dryRun: boolean) {
  return {
    dryRun,
    counts: {
      new: count(lines, "new"),
      added: count(lines, "added"),
      similar: count(lines, "similar"),
      duplicate: count(lines, "duplicate"),
      invalid: count(lines, "invalid"),
      failed: count(lines, "failed"),
    },
    lines,
  };
}

export const importService = {
  async preview(userId: number, body: ImportBody) {
    return report(await inspect(userId, body), true);
  },

  async commit(userId: number, body: ImportBody, agentId?: number) {
    const lines = await inspect(userId, body);
    for (const line of lines) {
      if (line.status === "similar" && !body.includeSimilar) continue;
      if (line.status !== "new" && line.status !== "similar") continue;
      const row = body.rows[line.index]!;
      try {
        const txn = await transactionService.create(
          userId,
          {
            type: row.type,
            amount: row.amount,
            date: row.date,
            categoryId: line.categoryId!,
            accountId: body.accountId,
            bookId: body.bookId,
            note: row.description,
            clientId: line.clientId,
            confirmSimilar: true,
          },
          agentId,
        );
        line.transactionId = txn.id;
        line.status = "added";
      } catch (e) {
        if (!(e instanceof AppError)) throw e;
        line.status = "failed";
        line.reason = e.message;
      }
    }
    return report(lines, false);
  },
};
