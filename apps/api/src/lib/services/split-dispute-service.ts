import { db } from "$/db";
import { p } from "$/db/prepared";
import {
  type SelectSplit,
  splitDisputesTable as D,
  splitsTable,
  usersTable,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import { and, eq } from "drizzle-orm";

import { disputeRooms, postMessage, splitForParticipant } from "./chat-service";
import { deliver } from "./reminder-service";

const SPLIT_NOT_FOUND = "Split not found";
const NO_OPEN = "No open dispute";

const ownedSplitQuery = db.query.splitsTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("dispute_owned_split");

const openQuery = db
  .select({
    splitId: D.splitId,
    description: splitsTable.description,
    userId: D.userId,
    name: usersTable.name,
    reason: D.reason,
    createdAt: D.createdAt,
  })
  .from(D)
  .innerJoin(splitsTable, eq(splitsTable.id, D.splitId))
  .innerJoin(usersTable, eq(usersTable.id, D.userId))
  .where(and(eq(splitsTable.userId, p("userId")), eq(D.status, "open")))
  .prepare("dispute_open");

/** Posts a dispute step in every room where the owner and the disputer
 * both see the split, so the conversation about it happens right there. */
async function post(
  split: SelectSplit,
  disputerId: number,
  senderId: number,
  step: "opened" | "resolved" | "withdrawn",
  reason: string,
) {
  for (const room of await disputeRooms(split, disputerId))
    await postMessage(room, {
      senderId,
      kind: "dispute",
      splitId: split.id,
      meta: { step, reason, description: split.description },
    });
}

/** The other side's inbox (the chat message itself does the push). */
const tell = (
  userId: number,
  split: SelectSplit,
  otherId: number,
  title: string,
  body: string,
) =>
  deliver({
    userId,
    kind: "shared",
    title,
    body,
    url: split.groupId ? `/chat/g${split.groupId}` : `/chat/u${otherId}`,
    dedupeKey: `dispute:${split.id}:${otherId}:${Date.now()}`,
    silent: true,
  }).catch((e) => console.error("[Dispute] notify", e));

const nameQuery = db.query.usersTable
  .findFirst({ where: { id: p("id") }, columns: { name: true } })
  .prepare("dispute_user_name");
const nameOf = async (id: number) =>
  (await nameQuery.execute({ id }))?.name ?? "Someone";

/** A tagged participant disputes a split; its owner resolves it. */
class SplitDisputeService {
  async #participantSplit(userId: number, splitId: number) {
    const split = await splitForParticipant(userId, splitId);
    if (!split) throw new AppError(404, SPLIT_NOT_FOUND);
    return split;
  }

  /** Closes the user's open dispute on the split; 404 when there is none. */
  async #close(
    splitId: number,
    userId: number,
    status: "withdrawn" | "resolved",
  ) {
    const [row] = await db
      .update(D)
      .set({ status, decidedAt: new Date() })
      .where(
        and(eq(D.splitId, splitId), eq(D.userId, userId), eq(D.status, "open")),
      )
      .returning();
    if (!row) throw new AppError(404, NO_OPEN);
    return row;
  }

  async open(userId: number, splitId: number, reason: string) {
    const split = await this.#participantSplit(userId, splitId);
    const text = reason.trim();
    await db
      .insert(D)
      .values({ splitId: split.id, userId, reason: text })
      .onConflictDoUpdate({
        target: [D.splitId, D.userId],
        set: {
          status: "open",
          reason: text,
          createdAt: new Date(),
          decidedAt: null,
        },
      });
    await post(split, userId, userId, "opened", text);
    const who = await nameOf(userId);
    void tell(
      split.userId,
      split,
      userId,
      `${who} disputed "${split.description}"`,
      `“${text}” Fix the bill or sort it out in the chat.`,
    );
  }

  async withdraw(userId: number, splitId: number) {
    const split = await this.#participantSplit(userId, splitId);
    const row = await this.#close(split.id, userId, "withdrawn");
    await post(split, userId, userId, "withdrawn", row.reason);
  }

  /** The split's owner settles a dispute (usually after editing the split). */
  async resolve(ownerId: number, splitId: number, disputerId: number) {
    const split = await ownedSplitQuery.execute({
      id: splitId,
      userId: ownerId,
    });
    if (!split) throw new AppError(404, SPLIT_NOT_FOUND);
    const row = await this.#close(split.id, disputerId, "resolved");
    await post(split, disputerId, ownerId, "resolved", row.reason);
    const who = await nameOf(ownerId);
    void tell(
      disputerId,
      split,
      ownerId,
      `${who} resolved your dispute on "${split.description}"`,
      "Have a look at the bill. You can dispute it again if it's still wrong.",
    );
  }

  /** Agreeing to a bill ends the user's own dispute, without a step of its own. */
  async closeQuietly(userId: number, splitId: number) {
    await db
      .update(D)
      .set({ status: "withdrawn", decidedAt: new Date() })
      .where(
        and(eq(D.splitId, splitId), eq(D.userId, userId), eq(D.status, "open")),
      );
  }

  /** Open disputes on the user's splits (for the Split & share page). */
  listOpen(userId: number) {
    return openQuery.execute({ userId });
  }
}

export const splitDisputeService = new SplitDisputeService();
