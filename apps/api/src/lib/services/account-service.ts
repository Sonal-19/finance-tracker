import { db, type Executor } from "$/db";
import { clientColumns, p } from "$/db/prepared";
import {
  accountsTable as A,
  recurringRulesTable as R,
  transactionsTable as T,
  transfersTable as TR,
} from "$/db/schema";
import { AppError, unique } from "$/lib/errors";
import { DEFAULT_ACCOUNTS } from "$/lib/utils/defaults";
import { amountOf } from "$/lib/utils/money";
import type {
  CreateAccount,
  UpdateAccount,
} from "$/lib/validations/account-validations";
import { and, eq, isNotNull, sql } from "drizzle-orm";

const DUPLICATE = "You already have an account with this name";
const NOT_FOUND = "Account not found";

// Each sum is a correlated subquery on an index that leads with the account
// id and carries the amount, so one round trip answers every total from
// indexes alone. drizzle drops the table prefix in a single-table select,
// which would turn `account_id = accounts.id` into `account_id = id`.
const ofAccount = (column: string) => sql.raw(`${column} = "accounts"."id"`);
const txnSum = (type: "credit" | "debit") =>
  sql<string>`(select coalesce(sum(t.amount), 0) from ${T} t where ${ofAccount("t.account_id")} and t.type = ${sql.raw(`'${type}'`)})`;
const transferSum = (column: "from_account_id" | "to_account_id") =>
  sql<string>`(select coalesce(sum(tr.amount), 0) from ${TR} tr where ${ofAccount(`tr.${column}`)})`;

const sums = {
  income: txnSum("credit"),
  expense: txnSum("debit"),
  transfersOut: transferSum("from_account_id"),
  transfersIn: transferSum("to_account_id"),
};
const balanceColumns = {
  account: A,
  ...sums,
  usage: sql<number>`(
    (select count(*) from ${T} t where ${ofAccount("t.account_id")})
    + (select count(*) from ${TR} tr where ${ofAccount("tr.from_account_id")} or ${ofAccount("tr.to_account_id")})
    + (select count(*) from ${R} r where ${ofAccount("r.account_id")})
  )::int`,
};
const byDefaultFirst = [sql`${A.defaultSince} nulls last`, A.id] as const;

const balancesQuery = db
  .select(balanceColumns)
  .from(A)
  .where(eq(A.userId, p("userId")))
  .orderBy(...byDefaultFirst)
  .prepare("account_balances");

const balanceQuery = db
  .select(balanceColumns)
  .from(A)
  .where(and(eq(A.userId, p("userId")), eq(A.id, p("id"))))
  .prepare("account_balance");

const totalBalanceQuery = db
  .select({
    total: sql<string>`coalesce(sum("accounts"."opening_balance" + ${sums.income} - ${sums.expense} - ${sums.transfersOut} + ${sums.transfersIn}), 0)`,
  })
  .from(A)
  .where(and(eq(A.userId, p("userId")), eq(A.status, "active")))
  .prepare("account_total_balance");

/** The default one, else the oldest active one. */
const defaultQuery = db
  .select({ id: A.id })
  .from(A)
  .where(and(eq(A.userId, p("userId")), eq(A.status, "active")))
  .orderBy(...byDefaultFirst)
  .limit(1)
  .prepare("account_default");

const ownedQuery = db.query.accountsTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("account_owned");

type BalanceRow = Awaited<ReturnType<typeof balancesQuery.execute>>[number];
/** Balance = opening + credits − debits − transfers out + transfers in. */
const toBalance = ({ account: a, ...r }: BalanceRow) => ({
  ...a,
  balance:
    a.openingBalance +
    amountOf(r.income) -
    amountOf(r.expense) -
    amountOf(r.transfersOut) +
    amountOf(r.transfersIn),
  income: amountOf(r.income),
  expense: amountOf(r.expense),
  transfersOut: amountOf(r.transfersOut),
  transfersIn: amountOf(r.transfersIn),
  /** Transactions, transfers and recurring rules referencing this account. */
  usage: r.usage,
});

class AccountService {
  /** Every new user starts with a bank account (default) and a cash wallet. */
  seedDefaults(ex: Executor, userId: number) {
    const now = new Date();
    return ex
      .insert(A)
      .values(
        DEFAULT_ACCOUNTS.map(({ isDefault, ...a }) => ({
          ...a,
          userId,
          defaultSince: isDefault ? now : null,
        })),
      )
      .returning();
  }

  /** The user's default account, else their oldest active one (defaults created if none). */
  async defaultId(userId: number, ex: Executor = db) {
    const [row] =
      ex === db
        ? await defaultQuery.execute({ userId })
        : await ex
            .select({ id: A.id })
            .from(A)
            .where(and(eq(A.userId, userId), eq(A.status, "active")))
            .orderBy(...byDefaultFirst)
            .limit(1);
    return row?.id ?? (await this.seedDefaults(ex, userId))[0]!.id;
  }

  owned(userId: number, id: number) {
    return ownedQuery.execute({ id, userId });
  }

  /** A requested account (the user's, not archived) or the default one. */
  async resolve(userId: number, requested?: number | null) {
    if (!requested)
      return { ok: true as const, id: await this.defaultId(userId) };
    const a = await this.owned(userId, requested);
    if (!a) return { ok: false as const, message: NOT_FOUND };
    if (a.status === "archived")
      return { ok: false as const, message: `"${a.name}" is archived` };
    return { ok: true as const, id: a.id };
  }

  async balances(userId: number) {
    return (await balancesQuery.execute({ userId })).map(toBalance);
  }

  async balance(userId: number, id: number) {
    const [row] = await balanceQuery.execute({ userId, id });
    if (!row) throw new AppError(404, NOT_FOUND);
    return toBalance(row);
  }

  /** Sum of active accounts' balances. */
  async totalBalance(userId: number) {
    const [row] = await totalBalanceQuery.execute({ userId });
    return amountOf(row?.total);
  }

  /** Accounts plus the net worth split: what you have vs what you owe (card dues). */
  async overview(userId: number) {
    const accounts = await this.balances(userId);
    let assets = 0;
    let liabilities = 0;
    for (const a of accounts) {
      if (a.status !== "active") continue;
      if (a.balance > 0) assets += a.balance;
      else liabilities -= a.balance;
    }
    return { accounts, total: assets - liabilities, assets, liabilities };
  }

  async create(userId: number, body: CreateAccount) {
    const [row] = await unique(
      () =>
        db
          .insert(A)
          .values({ ...body, name: body.name.trim(), userId })
          .returning(clientColumns(A)),
      DUPLICATE,
    );
    return row!;
  }

  /** Returns the message for what changed (archived / restored / updated). */
  async update(userId: number, id: number, body: UpdateAccount) {
    const account = await this.owned(userId, id);
    if (!account) throw new AppError(404, NOT_FOUND);
    if (body.status === "archived" && account.defaultSince)
      throw new AppError(
        400,
        "Make another account the default before archiving this one",
      );
    const statusChanged = body.status && body.status !== account.status;
    await unique(
      () =>
        db
          .update(A)
          .set({
            ...body,
            ...(body.name && { name: body.name.trim() }),
            ...(statusChanged && {
              archivedAt: body.status === "archived" ? new Date() : null,
            }),
          })
          .where(and(eq(A.id, id), eq(A.userId, userId))),
      DUPLICATE,
    );
    if (body.status === "archived") return `${account.name} archived`;
    if (body.status === "active" && account.status === "archived")
      return `${account.name} restored`;
    return "Account updated";
  }

  async makeDefault(userId: number, id: number) {
    const account = await this.owned(userId, id);
    if (!account) throw new AppError(404, NOT_FOUND);
    if (account.status === "archived")
      throw new AppError(400, "Restore the account first");
    await db.transaction(async (tx) => {
      await tx
        .update(A)
        .set({ defaultSince: null })
        .where(and(eq(A.userId, userId), isNotNull(A.defaultSince)));
      await tx
        .update(A)
        .set({ defaultSince: new Date() })
        .where(and(eq(A.id, id), eq(A.userId, userId)));
    });
    return account;
  }

  /** Only an unused, non-default account can go; others are archived instead. */
  async remove(userId: number, id: number) {
    const account = await this.balance(userId, id);
    if (account.defaultSince)
      throw new AppError(400, "You can't delete your default account");
    if (account.usage > 0)
      throw new AppError(
        409,
        `${account.name} has ${account.usage} ${account.usage === 1 ? "record" : "records"}. Archive it instead to keep your history.`,
      );
    await db.delete(A).where(and(eq(A.id, id), eq(A.userId, userId)));
    return account;
  }
}

export const accountService = new AccountService();
