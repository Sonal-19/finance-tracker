import { and, eq, sql } from "drizzle-orm";
import { db } from "$/db";
import { goalsTable as G, goalContributionsTable as GC } from "$/db/schema";
import { AppError } from "$/lib/errors";
import { amountOf } from "$/lib/utils/money";
import { today } from "$/lib/utils/period";
import type {
  AddContribution,
  CreateGoal,
  UpdateGoal,
} from "$/lib/validations/goal-validations";

const p = (name: string) => sql.placeholder(name);
const NOT_FOUND = "Goal not found";

const listQuery = db.query.goalsTable
  .findMany({
    where: { userId: p("userId") },
    extras: {
      saved: (g) =>
        sql<string>`(select coalesce(sum(${GC.amount}), 0) from ${GC} where ${GC.goalId} = ${g.id})`,
    },
    orderBy: { createdAt: "asc" },
  })
  .prepare("goal_list");

const ownedQuery = db.query.goalsTable
  .findFirst({
    where: { id: p("id"), userId: p("userId") },
    columns: { id: true },
  })
  .prepare("goal_owned");

const contributionsQuery = db.query.goalContributionsTable
  .findMany({
    where: { goalId: p("goalId") },
    orderBy: { date: "desc", id: "desc" },
  })
  .prepare("goal_contributions");

class GoalService {
  async list(userId: number) {
    return (await listQuery.execute({ userId })).map((g) => ({
      ...g,
      saved: amountOf(g.saved),
    }));
  }

  private async assertOwned(userId: number, id: number) {
    if (!(await ownedQuery.execute({ id, userId })))
      throw new AppError(404, NOT_FOUND);
  }

  async contributions(userId: number, goalId: number) {
    await this.assertOwned(userId, goalId);
    return contributionsQuery.execute({ goalId });
  }

  async create(userId: number, body: CreateGoal) {
    const [row] = await db
      .insert(G)
      .values({ ...body, name: body.name.trim(), userId })
      .returning();
    return { ...row!, saved: 0 };
  }

  async update(userId: number, id: number, body: UpdateGoal) {
    await this.assertOwned(userId, id);
    await db
      .update(G)
      .set({ ...body, ...(body.name && { name: body.name.trim() }) })
      .where(eq(G.id, id));
  }

  async remove(userId: number, id: number) {
    const [row] = await db
      .delete(G)
      .where(and(eq(G.id, id), eq(G.userId, userId)))
      .returning({ id: G.id });
    if (!row) throw new AppError(404, NOT_FOUND);
  }

  async addContribution(
    userId: number,
    goalId: number,
    { amount, date, note }: AddContribution,
  ) {
    await this.assertOwned(userId, goalId);
    if (amount === 0) throw new AppError(400, "Amount can't be zero");
    await db
      .insert(GC)
      .values({
        goalId,
        amount,
        date: date ?? today(),
        note: note?.trim() || null,
      });
    return amount > 0 ? "Money added to goal" : "Withdrawal recorded";
  }

  async removeContribution(userId: number, goalId: number, id: number) {
    await this.assertOwned(userId, goalId);
    const [row] = await db
      .delete(GC)
      .where(and(eq(GC.id, id), eq(GC.goalId, goalId)))
      .returning({ id: GC.id });
    if (!row) throw new AppError(404, "Entry not found");
  }
}

export const goalService = new GoalService();
