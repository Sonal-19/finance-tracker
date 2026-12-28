import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import { db } from "$/db";
import { agentsTable, usersTable } from "$/db/schema";
import { AppError } from "$/lib/errors";
import { eq } from "drizzle-orm";

import { agentOverview } from "./agent-overview";
import { attachmentService } from "./attachment-service";
import { categoryService } from "./category-service";
import { reportService } from "./report-service";
import { transactionService } from "./transaction-service";
import { createUser } from "./user-service";

const reachable = await db
  .select({ id: usersTable.id })
  .from(usersTable)
  .limit(1)
  .then(
    () => true,
    () => false,
  );

describe.skipIf(!reachable)("agent panel on a real database", () => {
  const tag = `panel${Date.now()}`;
  let user: Awaited<ReturnType<typeof createUser>>;
  let agent: typeof agentsTable.$inferSelect;
  let categoryId: number;
  const date = "2026-12-20";

  beforeAll(async () => {
    user = await createUser({
      name: "Panel",
      email: `${tag}@test.local`,
      username: tag,
      password: null,
    });
    const [row] = await db
      .insert(agentsTable)
      .values({
        userId: user.id,
        kind: "nixi",
        name: "Panel agent",
        state: "approved",
        access: "edit",
        secretHash: tag,
        decidedAt: new Date(),
      })
      .returning();
    agent = row!;
    const cats = await categoryService.list(user.id);
    categoryId = cats.find((c) => c.type === "debit")!.id;
  });

  afterAll(async () => {
    if (user) await db.delete(usersTable).where(eq(usersTable.id, user.id));
  });

  const add = (extra: object = {}, amount = 12_300) =>
    transactionService.create(
      user.id,
      {
        type: "debit",
        amount,
        categoryId,
        date,
        note: "panel test",
        clientId: crypto.randomUUID(),
        ...extra,
      },
      agent!.id,
    );

  test("a repeat is refused with the similar rows until confirmed", async () => {
    const first = await add();
    const err = await add().catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err.status).toBe(409);
    expect(err.data.similar[0].id).toBe(first.id);
    const again = await add({ confirmSimilar: true });
    expect(again.id).not.toBe(first.id);
  });

  test("the panel query searches, filters, sorts and pages", async () => {
    await add({ note: "needle" }, 99_900);
    const found = await transactionService.list(user.id, {
      q: "needle",
      from: date,
      to: date,
      sort: "largest",
      limit: 1,
    });
    expect(found.totals.count).toBe(1);
    expect(found.items[0]).toMatchObject({
      note: "needle",
      account: { id: expect.any(Number), name: expect.any(String) },
      book: { id: expect.any(Number) },
      splitId: null,
      originalCurrency: null,
    });
    const page = await transactionService.list(user.id, {
      from: date,
      to: date,
      sort: "largest",
      limit: 1,
      offset: 1,
    });
    expect(page.items[0]!.amount).toBe(12_300);
    expect(page.hasMore).toBe(true);
    const byAccount = await transactionService.list(user.id, {
      accountId: found.items[0]!.account.id,
      from: date,
      to: date,
    });
    expect(byAccount.totals.count).toBe(3);
  });

  test("an edit changes only what was sent", async () => {
    const t = await add({ note: "before" }, 5_000);
    await transactionService.update(user.id, t.id, {
      note: "after",
      baseUpdatedAt: new Date(t.updatedAt).toISOString(),
    });
    const now = await transactionService.mustGet(user.id, t.id);
    expect(now).toMatchObject({ note: "after", amount: 5_000, date });
  });

  test("add-up has a count, a payment-method split and a basis", async () => {
    const r = await reportService.summary(user.id, {
      period: "custom",
      from: date,
      to: date,
    });
    expect(r.current.count).toBe(4);
    expect(r.byAccount.reduce((n, a) => n + a.count, 0)).toBe(4);
    expect(r.byAccount.reduce((n, a) => n + a.expense, 0)).toBe(
      r.current.expense,
    );
    expect(r.basis).toContain("Transfers never count");
    const o = await agentOverview(user, agent!);
    expect(o.totalsMean.thisMonth).toBe(r.basis);
  });

  test("the overview shows the grant and what the agent did", async () => {
    const o = await agentOverview(user, agent!);
    expect(o.agent).toMatchObject({ access: "edit", expiresAt: null });
    expect(o.agent.grantedAt).toBeInstanceOf(Date);
    expect(o.agent.activity).toEqual([]);
    expect(o.recent[0]).toMatchObject({ splitId: null, currency: "INR" });
  });

  test("a file is listed, counted and removed on a transaction", async () => {
    const t = await add({ note: "receipt" }, 700);
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
      "base64",
    );
    const file = new File([png], "receipt.png", { type: "image/png" });
    const row = await attachmentService.upload(user.id, {
      transactionId: t.id,
      file,
    });
    const listed = await attachmentService.list(user.id, {
      transactionId: t.id,
    });
    expect(listed.map((f) => f.id)).toEqual([row.id]);
    const found = await transactionService.list(user.id, { q: "receipt" });
    expect(found.items[0]!.attachmentCount).toBe(1);
    await attachmentService.remove(user.id, row.id);
    expect(
      await attachmentService.list(user.id, { transactionId: t.id }),
    ).toEqual([]);
  });

  test("a file needs one owner and one of the user's own", async () => {
    const file = new File([new Uint8Array([1])], "x.png");
    const err = await attachmentService
      .upload(user.id, { transactionId: 999_999_999, file })
      .catch((e) => e);
    expect(err.status).toBe(404);
    const none = await attachmentService.list(user.id, {}).catch((e) => e);
    expect(none.status).toBe(400);
  });
});
