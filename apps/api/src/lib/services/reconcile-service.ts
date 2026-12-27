import { db } from "$/db";
import { reconcileOf } from "$/lib/utils/reconcile";
import { sql } from "drizzle-orm";

type Sums = Record<string, string | number | null>;

async function sums(query: ReturnType<typeof sql>) {
  const [row] = await db.execute<Sums>(query);
  return row ?? {};
}

export async function reconcile(userId: number) {
  const [ledger, moved, open, splits, counted] = await Promise.all([
    sums(sql`
      select
        coalesce(sum(t.amount) filter (where t.type = 'credit' and b.totals = 'included'), 0) as income,
        coalesce(sum(t.amount) filter (where t.type = 'debit' and b.totals = 'included'), 0) as expense,
        coalesce(sum(case when t.type = 'credit' then t.amount else -t.amount end) filter (where b.totals <> 'included'), 0) as separate
      from transactions t
      join accounts a on a.id = t.account_id
      join books b on b.id = t.book_id
      where t.user_id = ${userId} and a.status = 'active'`),
    sums(sql`
      select
        coalesce(sum(tr.amount) filter (where ta.status = 'active'), 0) as incoming,
        coalesce(sum(tr.amount) filter (where fa.status = 'active'), 0) as outgoing
      from transfers tr
      join accounts fa on fa.id = tr.from_account_id
      join accounts ta on ta.id = tr.to_account_id
      where tr.user_id = ${userId}`),
    sums(sql`
      select coalesce(sum(opening_balance), 0) as opening
      from accounts where user_id = ${userId} and status = 'active'`),
    sums(sql`
      select
        (select count(*)::int from splits where user_id = ${userId}) as count,
        (select coalesce(sum(total), 0) from splits where user_id = ${userId}) as total,
        (select count(*)::int from splits where user_id = ${userId} and own_share = 'skipped') as skipped,
        (select coalesce(sum(amount), 0) from transactions where user_id = ${userId} and split_id is not null) as recorded`),
    sums(sql`
      select
        coalesce(sum(t.amount) filter (where t.type = 'credit'), 0) as income,
        coalesce(sum(t.amount) filter (where t.type = 'debit'), 0) as expense,
        coalesce(sum(case when t.type = 'credit' then t.amount else -t.amount end) filter (where a.status = 'archived'), 0) as archived
      from transactions t
      join accounts a on a.id = t.account_id
      join books b on b.id = t.book_id
      where t.user_id = ${userId} and b.totals = 'included'`),
  ]);

  return reconcileOf({ ledger, moved, open, splits, counted });
}
