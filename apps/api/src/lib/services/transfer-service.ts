import { db } from "$/db";
import { p } from "$/db/prepared";
import { accountsTable, agentsTable, transfersTable as TR } from "$/db/schema";
import { AppError } from "$/lib/errors";
import { formatAmount } from "$/lib/utils/money";
import { today } from "$/lib/utils/period";
import type {
  CreateTransfer,
  ListTransfersQuery,
} from "$/lib/validations/account-validations";
import { and, desc, eq, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { accountService } from "./account-service";

const fromAcc = alias(accountsTable, "from_acc");
const toAcc = alias(accountsTable, "to_acc");

const listBase = () =>
  db
    .select({
      id: TR.id,
      amount: TR.amount,
      date: TR.date,
      note: TR.note,
      addedBy: agentsTable.name,
      from: {
        id: fromAcc.id,
        name: fromAcc.name,
        icon: fromAcc.icon,
        color: fromAcc.color,
      },
      to: {
        id: toAcc.id,
        name: toAcc.name,
        icon: toAcc.icon,
        color: toAcc.color,
      },
    })
    .from(TR)
    .innerJoin(fromAcc, eq(fromAcc.id, TR.fromAccountId))
    .innerJoin(toAcc, eq(toAcc.id, TR.toAccountId))
    .leftJoin(agentsTable, eq(agentsTable.id, TR.agentId));

const listQuery = listBase()
  .where(eq(TR.userId, p("userId")))
  .orderBy(desc(TR.date), desc(TR.id))
  .limit(p("limit"))
  .prepare("transfer_list");

const listByAccountQuery = listBase()
  .where(
    and(
      eq(TR.userId, p("userId")),
      or(
        eq(TR.fromAccountId, p("accountId")),
        eq(TR.toAccountId, p("accountId")),
      ),
    ),
  )
  .orderBy(desc(TR.date), desc(TR.id))
  .limit(p("limit"))
  .prepare("transfer_list_by_account");

const byClientIdQuery = db.query.transfersTable
  .findFirst({
    where: { userId: p("userId"), clientId: p("clientId") },
    columns: { id: true },
  })
  .prepare("transfer_by_client_id");

class TransferService {
  list(userId: number, { accountId, limit = 50 }: ListTransfersQuery) {
    return accountId
      ? listByAccountQuery.execute({ userId, accountId, limit })
      : listQuery.execute({ userId, limit });
  }

  async create(userId: number, body: CreateTransfer, agentId?: number) {
    if (body.fromAccountId === body.toAccountId)
      throw new AppError(400, "Pick two different accounts");
    const [from, to] = await Promise.all([
      accountService.owned(userId, body.fromAccountId),
      accountService.owned(userId, body.toAccountId),
    ]);
    if (!from || !to) throw new AppError(404, "Account not found");
    if (from.status === "archived" || to.status === "archived")
      throw new AppError(400, "Archived accounts can't be used");
    const [row] = await db
      .insert(TR)
      .values({
        userId,
        fromAccountId: from.id,
        toAccountId: to.id,
        amount: body.amount,
        date: body.date ?? today(),
        note: body.note?.trim() || null,
        agentId,
        clientId: body.clientId ?? null,
      })
      .onConflictDoNothing()
      .returning({ id: TR.id });
    const id =
      row?.id ??
      (await byClientIdQuery.execute({ userId, clientId: body.clientId! }))
        ?.id ??
      null;
    return {
      id,
      message: `Moved ${formatAmount(body.amount)} from ${from.name} to ${to.name}`,
    };
  }

  async remove(userId: number, id: number) {
    const [row] = await db
      .delete(TR)
      .where(and(eq(TR.id, id), eq(TR.userId, userId)))
      .returning({ id: TR.id });
    if (!row) throw new AppError(404, "Transfer not found");
  }
}

export const transferService = new TransferService();
