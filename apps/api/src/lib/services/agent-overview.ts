import type { SelectAgent, SelectUser } from "$/db/schema";
import { today } from "$/lib/utils/period";
import { REPORT_BASIS } from "$/lib/utils/totals-scope";

import { accountService } from "./account-service";
import { agentActivityService } from "./agent-activity-service";
import { bookService } from "./book-service";
import { categoryService } from "./category-service";
import { reportService } from "./report-service";
import { transactionService } from "./transaction-service";

const RECENT = 10;

export async function agentOverview(user: SelectUser, agent: SelectAgent) {
  const [categories, { accounts, total }, books, month, recent, activity] =
    await Promise.all([
      categoryService.list(user.id),
      accountService.overview(user.id),
      bookService.list(user.id),
      reportService.summary(user.id, { period: "month" }),
      transactionService.list(user.id, { limit: RECENT }),
      agentActivityService.recent(agent),
    ]);
  const inUse = <T extends { status: string }>(rows: T[]) =>
    rows.filter((r) => r.status === "active");
  return {
    agent: {
      name: agent.name,
      kind: agent.kind,
      access: agent.access!,
      expiresAt: agent.expiresAt,
      grantedAt: agent.decidedAt,
      lastUsedAt: agent.lastUsedAt,
      activity,
    },
    user: { name: user.name, username: user.username },
    today: today(),
    currency: "INR",
    amounts: "paise, so 100 is ₹1",
    thisMonth: month.current,
    balance: total,
    totalsMean: {
      thisMonth: REPORT_BASIS,
      balance:
        "Opening balances plus all transactions in every book, on active payment methods. It will not equal all-time income minus expense: see GET /api/accounts/reconcile.",
    },
    categories: categories.map(({ id, name, type }) => ({ id, name, type })),
    accounts: inUse(accounts).map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      balance: a.balance,
      default: a.defaultSince !== null,
    })),
    books: inUse(books).map((b) => ({
      id: b.id,
      name: b.name,
      default: b.defaultSince !== null,
    })),
    recent: recent.items.map((t) => ({
      id: t.id,
      type: t.type,
      amount: t.amount,
      date: t.date,
      note: t.note,
      category: t.category.name,
      categoryId: t.category.id,
      account: t.account.name,
      accountId: t.account.id,
      book: t.book.name,
      bookId: t.book.id,
      splitId: t.splitId,
      currency: t.originalCurrency ?? "INR",
      clientId: t.clientId,
      attachments: t.attachmentCount,
      addedBy: t.agent?.name ?? null,
    })),
    recentNote: `The latest ${RECENT} only. Search and page through all of them with GET /api/transactions?q=&accountId=&from=&to=&sort=&limit=100&offset=0`,
  };
}
