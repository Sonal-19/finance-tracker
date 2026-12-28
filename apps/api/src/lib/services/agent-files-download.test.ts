import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import { mainController } from "$/controllers";
import { db } from "$/db";
import {
  agentsTable,
  categoriesTable,
  splitsTable,
  usersTable,
} from "$/db/schema";
import { errorHandler } from "$/lib/errors";
import { and, eq } from "drizzle-orm";
import Elysia from "elysia";

import { hashSecret, newToken } from "./agent-secrets";
import { attachmentService } from "./attachment-service";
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

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
  "base64",
);

describe.skipIf(!reachable)("agent file view over HTTP", () => {
  const tag = `dl${Date.now()}`;
  const app = new Elysia().use(errorHandler).use(mainController);
  const token = newToken();
  let userId = 0;
  let txnFile = 0;
  let splitFile = 0;

  const get = (path: string, bearer: string | null = token) =>
    app.handle(
      new Request(`http://localhost/api/attachments${path}`, {
        headers: bearer ? { authorization: `Bearer ${bearer}` } : {},
      }),
    );

  beforeAll(async () => {
    const user = await createUser({
      name: "Dl",
      email: `${tag}@test.local`,
      username: tag,
      password: null,
    });
    userId = user.id;
    await db.insert(agentsTable).values({
      userId,
      kind: "nixi",
      name: "Dl agent",
      state: "approved",
      access: "read",
      secretHash: hashSecret(token),
      decidedAt: new Date(),
    });
    const [cat] = await db
      .select()
      .from(categoriesTable)
      .where(
        and(
          eq(categoriesTable.userId, userId),
          eq(categoriesTable.type, "debit"),
        ),
      );
    const t = await transactionService.create(userId, {
      clientId: crypto.randomUUID(),
      type: "debit",
      amount: 100,
      date: "2026-12-20",
      categoryId: cat!.id,
    } as never);
    const [split] = await db
      .insert(splitsTable)
      .values({
        userId,
        description: "Dinner",
        total: 1000,
        date: "2026-12-20",
      })
      .returning();
    const png = (n: string) => new File([PNG], n, { type: "image/png" });
    txnFile = (
      await attachmentService.upload(userId, {
        transactionId: t.id,
        file: png("t.png"),
      })
    ).id;
    splitFile = (
      await attachmentService.upload(userId, {
        splitId: split!.id,
        file: png("s.png"),
      })
    ).id;
  });

  afterAll(async () => {
    if (userId) await db.delete(usersTable).where(eq(usersTable.id, userId));
  });

  test("an agent with read access gets the bytes of transaction and split files", async () => {
    for (const id of [txnFile, splitFile]) {
      const res = await get(`/${id}/download`);
      expect(res.status).toBe(200);
      expect(res.headers.get("location")).toBeNull();
      expect(res.headers.get("content-type")).toStartWith("image/");
      expect((await res.blob()).size).toBeGreaterThan(0);
    }
  });

  test("no token, no file", async () => {
    expect((await get(`/${txnFile}/download`, null)).status).toBe(401);
  });
});
