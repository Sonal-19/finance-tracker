import { db } from "$/db";
import { anyOf, clientColumns, p } from "$/db/prepared";
import {
  peopleTable,
  splitGroupMembersTable as GM,
  splitGroupsTable as G,
  splitsTable,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import { amountOf } from "$/lib/utils/money";
import type {
  CreateSplitGroup,
  UpdateSplitGroup,
} from "$/lib/validations/split-group-validations";
import { and, desc, eq, sql } from "drizzle-orm";

import { peopleService } from "./people-service";
import { splitBalanceService } from "./split-balance-service";
import { splitService } from "./split-service";

const NOT_FOUND = "Group not found";

const listQuery = db
  .select({
    group: G,
    spent: sql<string>`coalesce((select sum(${splitsTable.total}) from ${splitsTable} where ${splitsTable.groupId} = "split_groups"."id"), 0)`,
  })
  .from(G)
  .where(eq(G.userId, p("userId")))
  .orderBy(desc(G.createdAt))
  .prepare("split_group_list");

const ownedQuery = db.query.splitGroupsTable
  .findFirst({ where: { id: p("id"), userId: p("userId") } })
  .prepare("split_group_owned");

const splitsQuery = db
  .select()
  .from(splitsTable)
  .where(
    and(
      eq(splitsTable.userId, p("userId")),
      eq(splitsTable.groupId, p("groupId")),
    ),
  )
  .orderBy(desc(splitsTable.date), desc(splitsTable.id))
  .prepare("split_group_splits");

const membersQuery = db
  .select({ groupId: GM.groupId, person: peopleTable })
  .from(GM)
  .innerJoin(peopleTable, eq(peopleTable.id, GM.personId))
  .where(anyOf(GM.groupId, "ids"))
  .orderBy(peopleTable.name)
  .prepare("split_group_members");

function members(groupIds: number[]) {
  if (!groupIds.length) return Promise.resolve([]);
  return membersQuery.execute({ ids: groupIds });
}

/** Replaces the member list with the user's own people among `memberIds`. */
async function setMembers(
  userId: number,
  groupId: number,
  memberIds: number[],
) {
  const people = await peopleService.owned(userId, [...new Set(memberIds)]);
  await db.delete(GM).where(eq(GM.groupId, groupId));
  if (people.length)
    await db
      .insert(GM)
      .values(people.map((person) => ({ groupId, personId: person.id })));
}

class SplitGroupService {
  owned(userId: number, id: number) {
    return ownedQuery.execute({ id, userId });
  }

  private async mustOwn(userId: number, id: number) {
    const group = await this.owned(userId, id);
    if (!group) throw new AppError(404, NOT_FOUND);
    return group;
  }

  async list(userId: number) {
    const groups = await listQuery.execute({ userId });
    const all = await members(groups.map((g) => g.group.id));
    return groups.map(({ group, spent }) => ({
      ...group,
      totalSpent: amountOf(spent),
      members: all.filter((m) => m.groupId === group.id).map((m) => m.person),
    }));
  }

  /** Members carry their overall balance (both sides' books), the number the chats show. */
  async detail(userId: number, id: number) {
    const group = await this.mustOwn(userId, id);
    const [groupMembers, balances, splitRows] = await Promise.all([
      members([group.id]),
      splitBalanceService.combined(userId),
      splitsQuery.execute({ userId, groupId: group.id }),
    ]);
    const splits = await splitService.hydrate(userId, splitRows);
    let totalSpent = 0;
    let myTotalShare = 0;
    let paidByMe = 0;
    for (const s of splits) {
      totalSpent += s.total;
      myTotalShare += s.myShare;
      if (!s.paidBy) paidByMe += s.total;
    }
    return {
      group,
      totalSpent,
      myTotalShare,
      paidByMe,
      members: groupMembers.map((m) => ({
        ...m.person,
        balance: splitBalanceService.toRupees(balances.get(m.person.id)),
      })),
      splits,
    };
  }

  async create(userId: number, { memberIds, ...body }: CreateSplitGroup) {
    const [group] = await db
      .insert(G)
      .values({
        name: body.name.trim(),
        icon: body.icon,
        color: body.color,
        userId,
      })
      .returning(clientColumns(G));
    await setMembers(userId, group!.id, memberIds);
    return group!;
  }

  async update(
    userId: number,
    id: number,
    { memberIds, ...rest }: UpdateSplitGroup,
  ) {
    const group = await this.mustOwn(userId, id);
    if (Object.keys(rest).length)
      await db
        .update(G)
        .set({ ...rest, ...(rest.name && { name: rest.name.trim() }) })
        .where(eq(G.id, group.id));
    if (memberIds) await setMembers(userId, group.id, memberIds);
  }

  async remove(userId: number, id: number) {
    const [row] = await db
      .delete(G)
      .where(and(eq(G.id, id), eq(G.userId, userId)))
      .returning({ id: G.id });
    if (!row) throw new AppError(404, NOT_FOUND);
  }
}

export const splitGroupService = new SplitGroupService();
