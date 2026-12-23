import { db } from "$/db";
import { anyOf, p, param } from "$/db/prepared";
import {
  categoriesTable,
  chatMessageHidesTable,
  chatMessagesTable as M,
  chatReadsTable,
  chatRoomsTable as R,
  peopleTable,
  settlementsTable,
  sharedSplitPrefsTable,
  splitDisputesTable,
  splitGroupMembersTable,
  splitGroupsTable,
  splitSharesTable,
  splitsTable,
  userBlocksTable,
  usersTable,
} from "$/db/schema";
import { and, asc, desc, eq, isNotNull, isNull, or, sql } from "drizzle-orm";

import { notHiddenFor } from "../chat-presence";

/** Chat's prepared statements: every read, and the writes each message or read makes. */

export const PAGE = 40;

export const groupQuery = db
  .select()
  .from(splitGroupsTable)
  .where(eq(splitGroupsTable.id, p("groupId")))
  .limit(1)
  .prepare("chat_group");

export const groupLinkedUsersQuery = db
  .select({ userId: peopleTable.linkedUserId })
  .from(splitGroupMembersTable)
  .innerJoin(peopleTable, eq(peopleTable.id, splitGroupMembersTable.personId))
  .where(
    and(
      eq(splitGroupMembersTable.groupId, p("groupId")),
      isNotNull(peopleTable.linkedUserId),
    ),
  )
  .prepare("chat_group_linked_users");

const linkedEitherWay = or(
  and(eq(peopleTable.userId, p("a")), eq(peopleTable.linkedUserId, p("b"))),
  and(eq(peopleTable.userId, p("b")), eq(peopleTable.linkedUserId, p("a"))),
);

export const pairLinkQuery = db
  .select({ id: peopleTable.id })
  .from(peopleTable)
  .where(linkedEitherWay)
  .limit(1)
  .prepare("chat_pair_link");

export const pairPersonsQuery = db
  .select({ id: peopleTable.id, userId: peopleTable.userId })
  .from(peopleTable)
  .where(linkedEitherWay)
  .prepare("chat_pair_persons");

export const pairBlockQuery = db
  .select({ id: userBlocksTable.userId })
  .from(userBlocksTable)
  .where(
    or(
      and(
        eq(userBlocksTable.userId, p("a")),
        eq(userBlocksTable.blockedUserId, p("b")),
      ),
      and(
        eq(userBlocksTable.userId, p("b")),
        eq(userBlocksTable.blockedUserId, p("a")),
      ),
    ),
  )
  .limit(1)
  .prepare("chat_pair_block");

export const directRoomQuery = db
  .select()
  .from(R)
  .where(and(eq(R.userLo, p("lo")), eq(R.userHi, p("hi"))))
  .limit(1)
  .prepare("chat_direct_room");

export const groupRoomQuery = db
  .select()
  .from(R)
  .where(eq(R.groupId, p("groupId")))
  .limit(1)
  .prepare("chat_group_room");

export const roomQuery = db
  .select()
  .from(R)
  .where(eq(R.id, p("id")))
  .limit(1)
  .prepare("chat_room");

export const roomsByIdsQuery = db
  .select()
  .from(R)
  .where(anyOf(R.id, "ids"))
  .prepare("chat_rooms_by_ids");

export const roomsOfUserQuery = db
  .select()
  .from(R)
  .where(
    or(
      eq(R.userLo, p("userId")),
      eq(R.userHi, p("userId")),
      sql`${R.groupId} in (select g.id from ${splitGroupsTable} g where g.user_id = ${p("userId")}
          union select m.group_id from ${splitGroupMembersTable} m join ${peopleTable} pp on pp.id = m.person_id where pp.linked_user_id = ${p("userId")})`,
    ),
  )
  .orderBy(desc(R.lastMessageAt))
  .prepare("chat_rooms_of_user");

export const personPartyQuery = db
  .select({
    personName: peopleTable.name,
    linked: peopleTable.linkedUserId,
    linkedName: usersTable.name,
  })
  .from(peopleTable)
  .leftJoin(usersTable, eq(usersTable.id, peopleTable.linkedUserId))
  .where(eq(peopleTable.id, p("personId")))
  .limit(1)
  .prepare("chat_person_party");

export const userNameQuery = db
  .select({ name: usersTable.name })
  .from(usersTable)
  .where(eq(usersTable.id, p("id")))
  .limit(1)
  .prepare("chat_user_name");

export const userCardQuery = db
  .select({
    id: usersTable.id,
    name: usersTable.name,
    username: usersTable.username,
    upiId: usersTable.upiId,
  })
  .from(usersTable)
  .where(eq(usersTable.id, p("id")))
  .limit(1)
  .prepare("chat_user_card");

export const usersByIdsQuery = db
  .select({
    id: usersTable.id,
    name: usersTable.name,
    username: usersTable.username,
  })
  .from(usersTable)
  .where(anyOf(usersTable.id, "ids"))
  .prepare("chat_users_by_ids");

export const senderNamesQuery = db
  .select({ id: usersTable.id, name: usersTable.name })
  .from(usersTable)
  .where(anyOf(usersTable.id, "ids"))
  .prepare("chat_sender_names");

export const groupNameQuery = db
  .select({ name: splitGroupsTable.name })
  .from(splitGroupsTable)
  .where(eq(splitGroupsTable.id, p("id")))
  .limit(1)
  .prepare("chat_group_name");

export const groupsByIdsQuery = db
  .select()
  .from(splitGroupsTable)
  .where(anyOf(splitGroupsTable.id, "ids"))
  .prepare("chat_groups_by_ids");

export const groupMemberPeopleQuery = db
  .select({
    id: peopleTable.id,
    name: peopleTable.name,
    linked: peopleTable.linkedUserId,
    linkedName: usersTable.name,
  })
  .from(splitGroupMembersTable)
  .innerJoin(peopleTable, eq(peopleTable.id, splitGroupMembersTable.personId))
  .leftJoin(usersTable, eq(usersTable.id, peopleTable.linkedUserId))
  .where(eq(splitGroupMembersTable.groupId, p("groupId")))
  .prepare("chat_group_member_people");

export const ownedSplitQuery = db
  .select({ groupId: splitsTable.groupId, payer: splitsTable.paidByPersonId })
  .from(splitsTable)
  .where(
    and(eq(splitsTable.id, p("splitId")), eq(splitsTable.userId, p("ownerId"))),
  )
  .limit(1)
  .prepare("chat_owned_split");

/** Users linked to a person on the split (sharing it or, with `payer`, paying it). */
export const splitLinkedUsersQuery = db
  .selectDistinct({ userId: peopleTable.linkedUserId })
  .from(peopleTable)
  .where(
    and(
      isNotNull(peopleTable.linkedUserId),
      or(
        sql`${peopleTable.id} in (select ${splitSharesTable.personId} from ${splitSharesTable} where ${splitSharesTable.splitId} = ${p("splitId")})`,
        eq(peopleTable.id, p("payer")),
      ),
    ),
  )
  .prepare("chat_split_linked_users");

export const splitCardInRoomQuery = db
  .select({ id: M.id })
  .from(M)
  .where(and(eq(M.roomId, p("roomId")), eq(M.splitId, p("splitId"))))
  .limit(1)
  .prepare("chat_split_card_in_room");

export const settlementQuery = db
  .select()
  .from(settlementsTable)
  .where(eq(settlementsTable.id, p("id")))
  .limit(1)
  .prepare("chat_settlement");

export const messageByClientIdQuery = db
  .select()
  .from(M)
  .where(and(eq(M.senderId, p("senderId")), eq(M.clientId, p("clientId"))))
  .limit(1)
  .prepare("chat_message_by_client_id");

/** The highest id at or before message `id` in display order (date, then id). */
export const readUpToQuery = db
  .select({ upTo: sql<number | null>`max(${M.id})` })
  .from(M)
  .where(
    and(
      eq(M.roomId, p("roomId")),
      sql`(${M.createdAt}, ${M.id}) <= (select m2.created_at, m2.id from ${M} m2 where m2.id = ${p("id")} and m2.room_id = ${p("roomId")})`,
    ),
  )
  .prepare("chat_read_up_to");

export const lastMessagesQuery = db
  .selectDistinctOn([M.roomId])
  .from(M)
  .where(and(anyOf(M.roomId, "ids"), notHiddenFor(p("viewerId"))))
  .orderBy(M.roomId, desc(M.createdAt), desc(M.id))
  .prepare("chat_last_messages");

export const unreadCountsQuery = db
  .select({ roomId: M.roomId, n: sql<number>`count(*)::int` })
  .from(M)
  .leftJoin(
    chatReadsTable,
    and(
      eq(chatReadsTable.roomId, M.roomId),
      eq(chatReadsTable.userId, p("viewerId")),
    ),
  )
  .where(
    and(
      anyOf(M.roomId, "ids"),
      sql`${M.id} > coalesce(${chatReadsTable.lastReadId}, 0)`,
      sql`${M.senderId} is distinct from ${p("viewerId")}`,
      notHiddenFor(p("viewerId")),
    ),
  )
  .groupBy(M.roomId)
  .prepare("chat_unread_counts");

export const messagesAfterQuery = db
  .select()
  .from(M)
  .where(
    and(
      eq(M.roomId, p("roomId")),
      sql`${M.id} > ${p("after")}`,
      notHiddenFor(p("viewerId")),
    ),
  )
  .orderBy(asc(M.createdAt), asc(M.id))
  .limit(200)
  .prepare("chat_messages_after");

export const messageDateQuery = db
  .select({ createdAt: M.createdAt })
  .from(M)
  .where(and(eq(M.roomId, p("roomId")), eq(M.id, p("id"))))
  .limit(1)
  .prepare("chat_message_date");

export const latestMessagesQuery = db
  .select()
  .from(M)
  .where(and(eq(M.roomId, p("roomId")), notHiddenFor(p("viewerId"))))
  .orderBy(desc(M.createdAt), desc(M.id))
  .limit(PAGE + 1)
  .prepare("chat_latest_messages");

export const messagesBeforeQuery = db
  .select()
  .from(M)
  .where(
    and(
      eq(M.roomId, p("roomId")),
      sql`(${M.createdAt}, ${M.id}) < (${p("beforeAt")}::timestamptz, ${p("beforeId")})`,
      notHiddenFor(p("viewerId")),
    ),
  )
  .orderBy(desc(M.createdAt), desc(M.id))
  .limit(PAGE + 1)
  .prepare("chat_messages_before");

export const messagesByIdsQuery = db
  .select()
  .from(M)
  .where(anyOf(M.id, "ids"))
  .prepare("chat_messages_by_ids");

export const cardSplitsQuery = db
  .select({
    split: splitsTable,
    ownerName: usersTable.name,
    category: {
      name: categoriesTable.name,
      icon: categoriesTable.icon,
      color: categoriesTable.color,
    },
    payerName: peopleTable.name,
    payerLinked: peopleTable.linkedUserId,
  })
  .from(splitsTable)
  .innerJoin(usersTable, eq(usersTable.id, splitsTable.userId))
  .leftJoin(categoriesTable, eq(categoriesTable.id, splitsTable.categoryId))
  .leftJoin(peopleTable, eq(peopleTable.id, splitsTable.paidByPersonId))
  .where(anyOf(splitsTable.id, "ids"))
  .prepare("chat_card_splits");

export const cardSharesQuery = db
  .select({
    splitId: splitSharesTable.splitId,
    personId: splitSharesTable.personId,
    amount: splitSharesTable.amount,
    value: splitSharesTable.value,
    name: peopleTable.name,
    linked: peopleTable.linkedUserId,
    linkedName: usersTable.name,
  })
  .from(splitSharesTable)
  .leftJoin(peopleTable, eq(peopleTable.id, splitSharesTable.personId))
  .leftJoin(usersTable, eq(usersTable.id, peopleTable.linkedUserId))
  .where(anyOf(splitSharesTable.splitId, "ids"))
  .orderBy(splitSharesTable.id)
  .prepare("chat_card_shares");

export const cardDisputesQuery = db
  .select({
    splitId: splitDisputesTable.splitId,
    userId: splitDisputesTable.userId,
    name: usersTable.name,
    status: splitDisputesTable.status,
    reason: splitDisputesTable.reason,
    createdAt: splitDisputesTable.createdAt,
    decidedAt: splitDisputesTable.decidedAt,
  })
  .from(splitDisputesTable)
  .innerJoin(usersTable, eq(usersTable.id, splitDisputesTable.userId))
  .where(anyOf(splitDisputesTable.splitId, "ids"))
  .prepare("chat_card_disputes");

/** Tagged users who still have to agree before the bill counts. */
export const cardAwaitingQuery = db
  .select({
    splitId: sharedSplitPrefsTable.splitId,
    userId: sharedSplitPrefsTable.userId,
    name: usersTable.name,
  })
  .from(sharedSplitPrefsTable)
  .innerJoin(usersTable, eq(usersTable.id, sharedSplitPrefsTable.userId))
  .where(
    and(
      anyOf(sharedSplitPrefsTable.splitId, "ids"),
      eq(sharedSplitPrefsTable.decision, "awaiting"),
      // Taken off the bill since: nothing left to agree to.
      sql`exists (select 1 from ${splitSharesTable} ss join ${peopleTable} pp on pp.id = ss.person_id where ss.split_id = ${sharedSplitPrefsTable.splitId} and pp.linked_user_id = ${sharedSplitPrefsTable.userId})`,
    ),
  )
  .prepare("chat_card_awaiting");

/** The split, when this tagged user shares in it or is down as its payer. */
export const splitForParticipantQuery = db
  .select({ split: splitsTable })
  .from(splitsTable)
  .where(
    and(
      eq(splitsTable.id, p("splitId")),
      sql`exists (select 1 from ${peopleTable} pp where pp.linked_user_id = ${p("userId")} and (pp.id = ${splitsTable.paidByPersonId} or pp.id in (select ss.person_id from ${splitSharesTable} ss where ss.split_id = ${splitsTable.id})))`,
    ),
  )
  .limit(1)
  .prepare("chat_split_for_participant");

export const messageRoomQuery = db
  .select({ room: R })
  .from(M)
  .innerJoin(R, eq(R.id, M.roomId))
  .where(eq(M.id, p("id")))
  .limit(1)
  .prepare("chat_message_room");

export const inRoomQuery = db.query.chatMessagesTable
  .findFirst({
    where: { id: p("id"), roomId: p("roomId") },
    columns: { id: true },
  })
  .prepare("chat_message_in_room");

export const linkedPersonQuery = db.query.peopleTable
  .findFirst({
    where: { userId: p("userId"), linkedUserId: p("linkedUserId") },
    columns: { id: true },
  })
  .prepare("chat_linked_person");

/* Backfill of a new room: one prepared pair per room kind. */

const S = splitsTable;
const ST = settlementsTable;
const splitColumns = {
  id: S.id,
  userId: S.userId,
  description: S.description,
  total: S.total,
  createdAt: S.createdAt,
};
const splitLinkedTo = (
  owner: ReturnType<typeof p>,
  other: ReturnType<typeof p>,
) =>
  and(
    eq(S.userId, owner),
    isNull(S.groupId),
    or(
      sql`exists (select 1 from ${splitSharesTable} ss join ${peopleTable} pp on pp.id = ss.person_id where ss.split_id = ${S.id} and pp.linked_user_id = ${other})`,
      sql`exists (select 1 from ${peopleTable} pp where pp.id = ${S.paidByPersonId} and pp.linked_user_id = ${other})`,
    ),
  );
const paidBetween = (
  owner: ReturnType<typeof p>,
  other: ReturnType<typeof p>,
) =>
  and(
    eq(ST.userId, owner),
    isNull(ST.groupId),
    sql`exists (select 1 from ${peopleTable} pp where pp.id = ${ST.personId} and pp.linked_user_id = ${other})`,
  );

export const groupSplitsQuery = db
  .select(splitColumns)
  .from(S)
  .where(eq(S.groupId, p("groupId")))
  .orderBy(desc(S.createdAt))
  .limit(200)
  .prepare("chat_backfill_group_splits");

export const directSplitsQuery = db
  .select(splitColumns)
  .from(S)
  .where(or(splitLinkedTo(p("lo"), p("hi")), splitLinkedTo(p("hi"), p("lo"))))
  .orderBy(desc(S.createdAt))
  .limit(200)
  .prepare("chat_backfill_direct_splits");

export const groupSettlementsQuery = db
  .select()
  .from(ST)
  .where(eq(ST.groupId, p("groupId")))
  .orderBy(desc(ST.createdAt))
  .limit(200)
  .prepare("chat_backfill_group_settlements");

export const directSettlementsQuery = db
  .select()
  .from(ST)
  .where(or(paidBetween(p("lo"), p("hi")), paidBetween(p("hi"), p("lo"))))
  .orderBy(desc(ST.createdAt))
  .limit(200)
  .prepare("chat_backfill_direct_settlements");

/* Hot writes: every message, read and hide. */

export const bumpRoomQuery = db
  .update(R)
  .set({ lastMessageAt: param<Date>("at") })
  .where(eq(R.id, p("id")))
  .prepare("chat_bump_room");

export const markReadQuery = db
  .insert(chatReadsTable)
  .values({
    roomId: param<number>("roomId"),
    userId: param<number>("userId"),
    lastReadId: param<number>("upTo"),
  })
  .onConflictDoUpdate({
    target: [chatReadsTable.roomId, chatReadsTable.userId],
    set: {
      lastReadId: sql`greatest(${chatReadsTable.lastReadId}, excluded.last_read_id)`,
      readAt: sql`now()`,
    },
  })
  .prepare("chat_mark_read");

export const deleteForEveryoneQuery = db
  .update(M)
  .set({ deletedAt: sql`now()`, body: "" })
  .where(
    and(
      eq(M.id, p("id")),
      eq(M.senderId, p("userId")),
      sql`${M.kind} in ('text', 'attachment')`,
    ),
  )
  .returning({ roomId: M.roomId, kind: M.kind })
  .prepare("chat_delete_for_everyone");

export const hideQuery = db
  .insert(chatMessageHidesTable)
  .values({ messageId: param<number>("id"), userId: param<number>("userId") })
  .onConflictDoNothing()
  .prepare("chat_hide");

export const unhideQuery = db
  .delete(chatMessageHidesTable)
  .where(
    and(
      eq(chatMessageHidesTable.messageId, p("id")),
      eq(chatMessageHidesTable.userId, p("userId")),
    ),
  )
  .prepare("chat_unhide");
