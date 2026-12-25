import { db } from "$/db";
import {
  chatMessagesTable,
  type ChatMeta,
  type SelectChatRoom,
  settlementsTable,
  type SettlementStatus,
  type splitsTable,
} from "$/db/schema";
import { billChanges, type BillSnapshot } from "$/lib/utils/bill-changes";
import { formatAmount } from "$/lib/utils/money";
import { eq, sql } from "drizzle-orm";

import { broadcast, postMessage } from "./messages";
import { ensureDirect, ensureGroup, splitRooms } from "./open";
import {
  cardSharesQuery,
  cardSplitsQuery,
  roomsByIdsQuery,
  settlementQuery,
  splitCardInRoomQuery,
  splitForParticipantQuery,
} from "./queries";
import { groupInfo, settlementParties } from "./rooms";

export async function billSnapshot(
  splitId: number,
): Promise<BillSnapshot | null> {
  const ids = [splitId];
  const [[row], shares] = await Promise.all([
    cardSplitsQuery.execute({ ids }),
    cardSharesQuery.execute({ ids }),
  ]);
  if (!row) return null;
  const sp = row.split;
  const owner = { key: "owner", userId: sp.userId, name: row.ownerName };
  const payer = shares.find((x) => x.personId === sp.paidByPersonId);
  return {
    description: sp.description,
    total: sp.total,
    date: sp.date,
    method: sp.method,
    note: sp.note,
    category: row.category?.name ?? null,
    payer:
      sp.paidByPersonId === null
        ? owner
        : {
            key: `p${sp.paidByPersonId}`,
            userId: row.payerLinked,
            name: payer?.linkedName ?? row.payerName ?? "Someone",
          },
    shares: shares.map((x) => ({
      ...(x.personId === null
        ? owner
        : {
            key: `p${x.personId}`,
            userId: x.linked,
            name: x.linkedName ?? x.name ?? "Someone",
          }),
      amount: x.amount,
      percent: sp.method === "percent" ? x.value : null,
    })),
  };
}

export async function postSplitEdit(
  ownerId: number,
  splitId: number,
  before: { bill: BillSnapshot | null; rooms: SelectChatRoom[]; at: Date },
) {
  const bill = await billSnapshot(splitId);
  if (!bill) return;
  const changes = before.bill ? billChanges(before.bill, bill) : [];
  const rooms = new Map(before.rooms.map((r) => [r.id, r]));
  for (const r of await splitRooms(ownerId, splitId)) rooms.set(r.id, r);
  const info = { description: bill.description, total: bill.total };
  for (const room of rooms.values()) {
    if (room.createdAt >= before.at) continue;
    const [had] = await splitCardInRoomQuery.execute({
      roomId: room.id,
      splitId,
    });
    if (!had) await postSplitCard(ownerId, splitId, "created", info, [room]);
    else if (changes.length)
      await postSplitCard(ownerId, splitId, "updated", { ...info, changes }, [
        room,
      ]);
  }
}

export async function postToSplitRooms(
  ownerId: number,
  senderId: number,
  split: { id: number; groupId: number | null },
  body: string,
) {
  for (const room of await disputeRooms(
    { ...split, userId: ownerId },
    senderId,
  )) {
    await postMessage(room, { senderId, kind: "system", body });
    await broadcast(room, { t: "refresh" });
  }
}

export async function postSplitCard(
  ownerId: number,
  splitId: number,
  action: "created" | "updated" | "deleted",
  info: Pick<ChatMeta, "changes"> & { description: string; total: number },
  rooms?: SelectChatRoom[],
) {
  const targets = rooms ?? (await splitRooms(ownerId, splitId));
  for (const room of targets) {
    if (action === "created") {
      const [had] = await splitCardInRoomQuery.execute({
        roomId: room.id,
        splitId,
      });
      if (had) continue;
    }
    await postMessage(room, {
      senderId: ownerId,
      kind: "split",
      splitId: action === "deleted" ? null : splitId,
      meta: { action, ...info },
    });
    if (action !== "created") await broadcast(room, { t: "refresh" });
  }
}

type Settlement = typeof settlementsTable.$inferSelect;

export async function settlementRoom(s: Settlement) {
  const p = await settlementParties(s);
  const room = s.groupId
    ? (await groupInfo(s.groupId))?.memberIds.includes(p.linked ?? -1)
      ? await ensureGroup(s.groupId)
      : null
    : p.linked && p.linked !== s.userId
      ? await ensureDirect(s.userId, p.linked)
      : null;
  return { room, ...p };
}

export async function postSettlementCard(settlementId: number) {
  const [s] = await settlementQuery.execute({ id: settlementId });
  if (!s) return;
  const { room, from, to } = await settlementRoom(s);
  if (!room) return;
  await postMessage(room, {
    senderId: s.userId,
    kind: "settlement",
    settlementId: s.id,
    meta: { amount: s.amount, from, to, status: s.status },
  });
  if (s.status === "confirmed") await broadcast(room, { t: "refresh" });
}

export async function postSettlementDecision(
  s: Settlement,
  decider: { id: number; name: string },
) {
  await patchSettlementCards(s.id, { status: s.status });
  const { room, from } = await settlementRoom(s);
  if (!room) return;
  const amount = formatAmount(s.amount);
  await postMessage(room, {
    senderId: decider.id,
    kind: "system",
    body:
      s.status === "confirmed"
        ? `${decider.name} confirmed ${amount} from ${from.name}`
        : `${decider.name} hasn't received ${amount} from ${from.name}`,
  });
}

export async function sharesGroup(
  userId: number,
  otherId: number | null,
  groupId: number,
) {
  if (!otherId) return false;
  const info = await groupInfo(groupId);
  return !!info?.memberIds.includes(userId) && info.memberIds.includes(otherId);
}

export async function patchSettlementCards(
  settlementId: number,
  patch: { status: SettlementStatus } | { removed: true },
) {
  const M = chatMessagesTable;
  // Built in SQL: a JSON parameter would be encoded twice (a jsonb string).
  const change =
    "status" in patch
      ? sql`jsonb_build_object('status', ${patch.status}::text)`
      : sql`'{"removed":true}'::jsonb`;
  const rows = await db
    .update(M)
    .set({ meta: sql`${M.meta} || ${change}` })
    .where(eq(M.settlementId, settlementId))
    .returning({ roomId: M.roomId });
  const ids = [...new Set(rows.map((r) => r.roomId))];
  if (!ids.length) return;
  const rooms = await roomsByIdsQuery.execute({ ids });
  for (const room of rooms) await broadcast(room, { t: "refresh" });
}

export async function splitForParticipant(userId: number, splitId: number) {
  const [row] = await splitForParticipantQuery.execute({ splitId, userId });
  return row?.split ?? null;
}

export async function disputeRooms(
  split: Pick<typeof splitsTable.$inferSelect, "id" | "groupId" | "userId">,
  userId: number,
) {
  if (split.groupId) {
    const info = await groupInfo(split.groupId);
    return info ? [await ensureGroup(split.groupId)] : [];
  }
  return [await ensureDirect(split.userId, userId)];
}
