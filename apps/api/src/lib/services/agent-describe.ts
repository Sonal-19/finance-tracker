import { db } from "$/db";
import { p } from "$/db/prepared";
import { AppError } from "$/lib/errors";
import { formatAmount } from "$/lib/utils/money";

const mine = { id: p("id"), userId: p("userId") } as const;
const q = db.query;
const named = { where: mine, columns: { name: true } } as const;

const category = q.categoriesTable
  .findFirst(named)
  .prepare("agent_name_category");
const account = q.accountsTable.findFirst(named).prepare("agent_name_account");
const book = q.booksTable.findFirst(named).prepare("agent_name_book");
const goal = q.goalsTable.findFirst(named).prepare("agent_name_goal");
const event = q.eventsTable.findFirst(named).prepare("agent_name_event");
const person = q.peopleTable.findFirst(named).prepare("agent_name_person");
const group = q.splitGroupsTable.findFirst(named).prepare("agent_name_group");
const reminder = q.remindersTable
  .findFirst({ where: mine, columns: { title: true } })
  .prepare("agent_name_reminder");
const split = q.splitsTable
  .findFirst({ where: mine })
  .prepare("agent_name_split");
const transfer = q.transfersTable
  .findFirst({ where: mine })
  .prepare("agent_name_transfer");
const settlement = q.settlementsTable
  .findFirst({ where: mine })
  .prepare("agent_name_settlement");
const attachment = q.attachmentsTable
  .findFirst({ where: mine })
  .prepare("agent_name_attachment");
const transaction = q.transactionsTable
  .findFirst({ where: mine, with: { category: true } })
  .prepare("agent_name_transaction");
const rule = q.recurringRulesTable
  .findFirst({ where: mine, with: { category: true } })
  .prepare("agent_name_rule");
const budget = q.budgetsTable
  .findFirst({ where: mine, with: { category: true } })
  .prepare("agent_name_budget");

type Args = { id: number; userId: number };
type Named = { execute: (a: Args) => Promise<{ name: string } | undefined> };

const byName = (what: string, query: Named) => async (a: Args) => {
  const row = await query.execute(a);
  return row && `${what} "${row.name}"`;
};
const money = (r: { amount: number; date: string }) =>
  `${formatAmount(r.amount)} on ${r.date}`;

const SUMMARY: Record<string, (a: Args) => Promise<string | undefined>> = {
  categories: byName("category", category),
  accounts: byName("payment method", account),
  books: byName("book", book),
  goals: byName("savings goal", goal),
  events: byName("event", event),
  people: byName("person", person),
  "split-groups": byName("group", group),
  reminders: async (a) => {
    const r = await reminder.execute(a);
    return r && `reminder "${r.title}"`;
  },
  splits: async (a) => {
    const r = await split.execute(a);
    return (
      r && `split "${r.description}", ${formatAmount(r.total)} on ${r.date}`
    );
  },
  transfers: async (a) => {
    const r = await transfer.execute(a);
    return r && `transfer of ${money(r)}`;
  },
  settlements: async (a) => {
    const r = await settlement.execute(a);
    return r && `payment of ${money(r)}`;
  },
  attachments: async (a) =>
    (await attachment.execute(a)) && "a photo or file on an entry",
  transactions: async (a) => {
    const r = await transaction.execute(a);
    return (
      r &&
      `${r.type === "credit" ? "income" : "expense"} "${r.note || r.category.name}", ${money(r)}`
    );
  },
  recurring: async (a) => {
    const r = await rule.execute(a);
    return (
      r &&
      `recurring entry "${r.note || r.category.name}", ${formatAmount(r.amount)}`
    );
  },
  budgets: async (a) => {
    const r = await budget.execute(a);
    return (
      r && `budget for "${r.category.name}", ${formatAmount(r.amount)} a month`
    );
  },
};

const PART: Record<string, string> = {
  contributions: "a contribution to",
  link: "the SpentOwl link with",
};

// `path` is the real one, like /api/goals/3/contributions/9.
export async function describeDelete(userId: number, path: string) {
  const [, , resource = "", id, part] = path.split("/");
  const summary = await SUMMARY[resource]?.({ userId, id: Number(id) });
  if (!summary) throw new AppError(404, "There is nothing with that id");
  return part ? `${PART[part] ?? part} ${summary}` : summary;
}
