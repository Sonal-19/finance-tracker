import { db, type TX } from "$/db";
import { anyOf, p } from "$/db/prepared";
import {
  categoriesTable,
  peopleTable,
  recurringRulesTable,
  recurringSharesTable,
  type SelectRecurringRule,
  type SelectRecurringShare,
  usersTable,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import { amountOf, formatAmount } from "$/lib/utils/money";
import { and, eq, ne } from "drizzle-orm";

import { categoryService } from "./category-service";
import { recurringService } from "./recurring-service";
import { deliver } from "./reminder-service";
import { splitTaggingService } from "./split-tagging-service";

const R = recurringRulesTable;
const S = recurringSharesTable;

export const FREQ_TEXT = {
  daily: "every day",
  weekly: "every week",
  monthly: "every month",
  yearly: "every year",
} as const;

export const dateText = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

/** Fields the owner controls on a copy; the tagged user can't edit them. */
export const OWNER_FIELDS = [
  "type",
  "amount",
  "frequency",
  "startDate",
  "endDate",
  "note",
] as const;

type Owner = { id: number; name: string; username?: string | null };
type ShareItem = { personId: number; amount: number; reinvite?: boolean };
type EndReason = "stopped sharing" | "deleted the rule" | "untagged you";
type PersonShares = Awaited<ReturnType<typeof sharesOfPersonQuery.execute>>;

const INVITATION_NOT_FOUND = "Invitation not found";

const userQuery = db
  .select({
    id: usersTable.id,
    name: usersTable.name,
    username: usersTable.username,
  })
  .from(usersTable)
  .where(eq(usersTable.id, p("id")))
  .limit(1)
  .prepare("rshare_user");

const categoryNameQuery = db
  .select({ name: categoriesTable.name })
  .from(categoriesTable)
  .where(eq(categoriesTable.id, p("id")))
  .limit(1)
  .prepare("rshare_category_name");

const ruleQuery = db
  .select()
  .from(R)
  .where(eq(R.id, p("id")))
  .limit(1)
  .prepare("rshare_rule");

const sharesOfRuleQuery = db
  .select()
  .from(S)
  .where(eq(S.ruleId, p("ruleId")))
  .prepare("rshare_of_rule");

const liveSharesOfRuleQuery = db
  .select()
  .from(S)
  .where(and(eq(S.ruleId, p("ruleId")), ne(S.status, "declined")))
  .prepare("rshare_live_of_rule");

const shareOfCopyQuery = db
  .select()
  .from(S)
  .where(eq(S.copyRuleId, p("copyRuleId")))
  .limit(1)
  .prepare("rshare_of_copy");

const hasSharesQuery = db
  .select({ id: S.id })
  .from(S)
  .where(eq(S.ruleId, p("ruleId")))
  .limit(1)
  .prepare("rshare_has");

const sharesOfPersonQuery = db
  .select({ share: S, rule: R })
  .from(S)
  .innerJoin(R, eq(R.id, S.ruleId))
  .where(and(eq(S.ownerId, p("ownerId")), eq(S.personId, p("personId"))))
  .prepare("rshare_of_person");

const invitationQuery = db
  .select({ share: S, rule: R })
  .from(S)
  .innerJoin(R, eq(R.id, S.ruleId))
  .where(and(eq(S.id, p("id")), eq(S.userId, p("userId"))))
  .limit(1)
  .prepare("rshare_invitation");

const incomingQuery = db
  .select({
    share: S,
    rule: R,
    ownerName: usersTable.name,
    ownerUsername: usersTable.username,
    category: {
      id: categoriesTable.id,
      name: categoriesTable.name,
      icon: categoriesTable.icon,
      color: categoriesTable.color,
    },
  })
  .from(S)
  .innerJoin(R, eq(R.id, S.ruleId))
  .innerJoin(usersTable, eq(usersTable.id, S.ownerId))
  .innerJoin(categoriesTable, eq(categoriesTable.id, R.categoryId))
  .where(
    and(
      eq(S.userId, p("userId")),
      eq(S.status, "pending"),
      ne(R.status, "completed"),
    ),
  )
  .orderBy(S.createdAt)
  .prepare("rshare_incoming");

const sharesOfRulesQuery = db
  .select({ share: S, name: peopleTable.name, username: usersTable.username })
  .from(S)
  .innerJoin(peopleTable, eq(peopleTable.id, S.personId))
  .innerJoin(usersTable, eq(usersTable.id, S.userId))
  .where(anyOf(S.ruleId, "ids"))
  .orderBy(peopleTable.name)
  .prepare("rshare_of_rules");

const sourcesQuery = db
  .select({
    shareId: S.id,
    copyRuleId: S.copyRuleId,
    ownerName: usersTable.name,
    ownerUsername: usersTable.username,
    ownerAmount: R.amount,
  })
  .from(S)
  .innerJoin(usersTable, eq(usersTable.id, S.ownerId))
  .innerJoin(R, eq(R.id, S.ruleId))
  .where(anyOf(S.copyRuleId, "ids"))
  .prepare("rshare_sources");

const ownedPeopleQuery = db
  .select()
  .from(peopleTable)
  .where(and(eq(peopleTable.userId, p("userId")), anyOf(peopleTable.id, "ids")))
  .prepare("rshare_owned_people");

const ownerLabel = (o: Owner) =>
  o.username ? `${o.name} (@${o.username})` : o.name;

const someone = async (userId: number) => {
  const [u] = await userQuery.execute({ id: userId });
  return u ? ownerLabel(u) : "Someone";
};

async function ruleTitle(
  rule: Pick<SelectRecurringRule, "note" | "categoryId">,
) {
  if (rule.note?.trim()) return rule.note.trim();
  const [c] = await categoryNameQuery.execute({ id: rule.categoryId });
  return c?.name ?? "Recurring entry";
}

const notify = (
  userId: number,
  shareId: number,
  event: string,
  title: string,
  body: string,
) =>
  deliver({
    userId,
    kind: "shared",
    url: "/recurring",
    dedupeKey: `rshare:${shareId}:${event}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`,
    title,
    body,
  }).catch((err) => console.error("[RecurringShare] notify failed", err));

const scaledShare = (share: number, before: number, after: number) =>
  Math.max(1, Math.round((share * after) / Math.max(1, before)));

function ownerEditLines(
  before: SelectRecurringRule,
  after: SelectRecurringRule,
) {
  const lines: string[] = [];
  if (after.frequency !== before.frequency)
    lines.push(
      `Repeats ${FREQ_TEXT[before.frequency]} → ${FREQ_TEXT[after.frequency]}`,
    );
  if (after.startDate !== before.startDate)
    lines.push(`Restarts from ${dateText(after.startDate)}`);
  if (after.endDate !== before.endDate)
    lines.push(
      after.endDate
        ? `Ends on ${dateText(after.endDate)}`
        : "No end date any more",
    );
  if ((after.note ?? "") !== (before.note ?? ""))
    lines.push(after.note ? `Renamed to "${after.note}"` : "Label removed");
  if (after.status !== before.status && after.status !== "completed")
    lines.push(
      after.status === "paused"
        ? "Paused: nothing is added until it's resumed"
        : "Resumed",
    );
  return lines;
}

class RecurringShareService {
  /** Who each rule is shared with (owner's view). */
  async ofRules(ruleIds: number[]) {
    if (!ruleIds.length) return [];
    const rows = await sharesOfRulesQuery.execute({ ids: ruleIds });
    return rows.map(({ share, name, username }) => ({
      id: share.id,
      ruleId: share.ruleId,
      personId: share.personId,
      name,
      username,
      amount: amountOf(share.amount),
      status: share.status,
      decidedAt: share.decidedAt,
    }));
  }

  /** Who shares each of these copies with the user (copy view). */
  sourcesOf(copyIds: number[]) {
    if (!copyIds.length) return Promise.resolve([]);
    return sourcesQuery.execute({ ids: copyIds });
  }

  async ofCopy(copyRuleId: number) {
    const [share] = await shareOfCopyQuery.execute({ copyRuleId });
    return share;
  }

  async isShared(ruleId: number) {
    return (await hasSharesQuery.execute({ ruleId })).length > 0;
  }

  /** Invitations waiting for the user, with the category their copy would get. */
  async incoming(userId: number) {
    const rows = await incomingQuery.execute({ userId });
    return Promise.all(
      rows.map(async (r) => {
        const match =
          r.rule.type === "debit"
            ? await splitTaggingService.matchCategory(
                db,
                userId,
                r.rule.categoryId,
              )
            : null;
        return {
          id: r.share.id,
          amount: amountOf(r.share.amount),
          ownerName: r.ownerName,
          ownerUsername: r.ownerUsername,
          createdAt: r.share.createdAt,
          rule: {
            type: r.rule.type,
            amount: amountOf(r.rule.amount),
            note: r.rule.note,
            frequency: r.rule.frequency,
            startDate: r.rule.startDate,
            endDate: r.rule.endDate,
            nextRunDate: r.rule.nextRunDate,
            status: r.rule.status,
          },
          category: r.category,
          suggestedCategoryId: match?.categoryId ?? null,
        };
      }),
    );
  }

  /**
   * Replaces who a rule is shared with: new people are invited, removed ones
   * lose the share (their copy pauses), changed amounts reach their copy.
   * Declined people stay declined unless `reinvite`. Returns how many were invited.
   */
  async set(owner: Owner, rule: SelectRecurringRule, items: ShareItem[]) {
    const ids = [...new Set(items.map((i) => i.personId))];
    if (ids.length !== items.length)
      throw new AppError(400, "A person is listed twice");
    const people = await this.#taggedPeople(owner, ids);

    const existing = await sharesOfRuleQuery.execute({ ruleId: rule.id });
    const title = await ruleTitle(rule);
    const who = ownerLabel(owner);
    const kind = rule.type === "credit" ? "income" : "expense";
    const sched = `${FREQ_TEXT[rule.frequency]}, next on ${dateText(rule.nextRunDate)}`;
    let invited = 0;

    for (const s of existing)
      if (!ids.includes(s.personId))
        await this.#end(s, owner, title, "stopped sharing");

    for (const item of items) {
      const person = people.find((x) => x.id === item.personId)!;
      const s = existing.find((e) => e.personId === item.personId);
      const invite = (shareId: number) =>
        notify(
          person.linkedUserId!,
          shareId,
          "invite",
          `${who} shared "${title}" with you`,
          `Recurring ${kind} · your share ${formatAmount(item.amount)} ${sched}. Accept to add it to your recurring entries.`,
        );

      if (!s) {
        const [row] = await db
          .insert(S)
          .values({
            ruleId: rule.id,
            ownerId: owner.id,
            personId: person.id,
            userId: person.linkedUserId!,
            amount: item.amount,
          })
          .returning({ id: S.id });
        invited++;
        await invite(row!.id);
        continue;
      }

      if (s.status === "declined") {
        if (item.reinvite) {
          await db
            .update(S)
            .set({
              status: "pending",
              amount: item.amount,
              decidedAt: null,
              copyRuleId: null,
            })
            .where(eq(S.id, s.id));
          invited++;
          await invite(s.id);
        } else if (s.amount !== item.amount) {
          await db.update(S).set({ amount: item.amount }).where(eq(S.id, s.id));
        }
        continue;
      }

      if (s.amount === item.amount) continue;
      await db.update(S).set({ amount: item.amount }).where(eq(S.id, s.id));
      if (s.status !== "accepted" || !s.copyRuleId) continue;
      await db
        .update(R)
        .set({ amount: item.amount })
        .where(eq(R.id, s.copyRuleId));
      await notify(
        s.userId,
        s.id,
        "amount",
        `${who} changed your share of "${title}"`,
        `Your share: ${formatAmount(s.amount)} → ${formatAmount(item.amount)} ${FREQ_TEXT[rule.frequency]}, from ${dateText(rule.nextRunDate)}.`,
      );
    }
    return invited;
  }

  /** Before the owner deletes a rule: every share ends. */
  async endAllOf(owner: Owner, rule: SelectRecurringRule) {
    const shares = await sharesOfRuleQuery.execute({ ruleId: rule.id });
    if (!shares.length) return;
    const title = await ruleTitle(rule);
    for (const s of shares)
      await this.#end(s, owner, title, "deleted the rule");
  }

  /** A person's shares, read before they're untagged or removed. */
  ofPerson(ownerId: number, personId: number) {
    return sharesOfPersonQuery.execute({ ownerId, personId });
  }

  /** Ends shares read with `ofPerson`. */
  async endOfPerson(owner: Owner, rows: PersonShares) {
    for (const { share, rule } of rows)
      await this.#end(share, owner, await ruleTitle(rule), "untagged you");
  }

  /** The tagged user accepts: their own rule is created for their share. */
  async accept(
    userId: number,
    shareId: number,
    pick: { categoryId?: number; accountId: number; bookId: number },
  ) {
    const [row] = await invitationQuery.execute({ id: shareId, userId });
    if (row?.share.status !== "pending")
      throw new AppError(404, INVITATION_NOT_FOUND);
    const { share, rule } = row;
    if (rule.status === "completed")
      throw new AppError(400, "This recurring entry has ended");

    const categoryId = await this.#copyCategory(userId, rule, pick.categoryId);
    const copyId = await db.transaction(async (tx: TX) => {
      const [fresh] = await tx
        .select({ status: S.status })
        .from(S)
        .where(eq(S.id, share.id))
        .for("update");
      if (fresh?.status !== "pending") return null;
      const [copy] = await tx
        .insert(R)
        .values({
          userId,
          type: rule.type,
          amount: share.amount,
          categoryId,
          accountId: pick.accountId,
          bookId: pick.bookId,
          note: rule.note,
          frequency: rule.frequency,
          startDate: rule.startDate,
          endDate: rule.endDate,
          // From the owner's next one on: nothing already past is posted.
          nextRunDate: rule.nextRunDate,
          status: rule.status,
          pausedAt: rule.status === "paused" ? new Date() : null,
        })
        .returning({ id: R.id });
      await tx
        .update(S)
        .set({
          status: "accepted",
          copyRuleId: copy!.id,
          decidedAt: new Date(),
        })
        .where(eq(S.id, share.id));
      return copy!.id;
    });
    if (!copyId) throw new AppError(404, INVITATION_NOT_FOUND);

    await notify(
      share.ownerId,
      share.id,
      "accepted",
      `${await someone(userId)} accepted "${await ruleTitle(rule)}"`,
      `Their share of ${formatAmount(share.amount)} now repeats ${FREQ_TEXT[rule.frequency]} in their own account.`,
    );
    return copyId;
  }

  async decline(userId: number, shareId: number) {
    const [row] = await db
      .update(S)
      .set({ status: "declined", decidedAt: new Date() })
      .where(
        and(eq(S.id, shareId), eq(S.userId, userId), eq(S.status, "pending")),
      )
      .returning();
    if (!row) throw new AppError(404, INVITATION_NOT_FOUND);
    await this.#tellOwner(
      row,
      userId,
      "declined",
      "They won't get your shared recurring entry. You can invite them again from Recurring → Share.",
    );
  }

  /** The tagged user deletes their copy: the share becomes declined. */
  async leave(userId: number, copyRuleId: number) {
    const [row] = await db
      .update(S)
      .set({ status: "declined", decidedAt: new Date(), copyRuleId: null })
      .where(and(eq(S.copyRuleId, copyRuleId), eq(S.userId, userId)))
      .returning();
    if (!row) return;
    await this.#tellOwner(
      row,
      userId,
      "left",
      "They deleted their copy of your shared recurring entry.",
    );
  }

  /**
   * After the owner edited a rule: every accepted copy follows (schedule,
   * label, pause/resume, share scaled with the amount) and its user is told
   * what changed.
   */
  async syncOwnerEdit(
    owner: Owner,
    before: SelectRecurringRule,
    after: SelectRecurringRule,
  ) {
    const shares = await liveSharesOfRuleQuery.execute({ ruleId: after.id });
    if (!shares.length) return;
    const restart = after.startDate !== before.startDate;
    const statusChanged =
      after.status !== before.status && after.status !== "completed";
    const lines = ownerEditLines(before, after);
    const title = await ruleTitle(before);
    const who = ownerLabel(owner);

    for (const s of shares) {
      const amount =
        after.amount !== before.amount
          ? scaledShare(s.amount, before.amount, after.amount)
          : s.amount;
      if (amount !== s.amount)
        await db.update(S).set({ amount }).where(eq(S.id, s.id));
      if (s.status !== "accepted" || !s.copyRuleId) continue;
      await db
        .update(R)
        .set({
          amount,
          frequency: after.frequency,
          endDate: after.endDate,
          note: after.note,
          ...(restart && {
            startDate: after.startDate,
            nextRunDate: after.startDate,
          }),
          ...(statusChanged && {
            status: after.status,
            pausedAt: after.status === "paused" ? new Date() : null,
          }),
        })
        .where(and(eq(R.id, s.copyRuleId), eq(R.userId, s.userId)));
      // A copy resumed after a pause catches up on what it missed.
      if (statusChanged && after.status === "active")
        await recurringService.runDue(s.userId);
      const all =
        amount !== s.amount
          ? [
              `Your share ${formatAmount(s.amount)} → ${formatAmount(amount)} (total ${formatAmount(before.amount)} → ${formatAmount(after.amount)})`,
              ...lines,
            ]
          : lines;
      if (all.length)
        await notify(
          s.userId,
          s.id,
          "edit",
          `${who} changed "${title}"`,
          `${all.join(". ")}.`,
        );
    }
  }

  async #taggedPeople(owner: Owner, ids: number[]) {
    const people = ids.length
      ? await ownedPeopleQuery.execute({ userId: owner.id, ids })
      : [];
    if (people.length !== ids.length)
      throw new AppError(400, "Person not found");
    const untagged = people.find(
      (x) => !x.linkedUserId || x.linkedUserId === owner.id,
    );
    if (untagged)
      throw new AppError(
        400,
        `${untagged.name} isn't tagged with a username yet. Tag them on their page first.`,
      );
    const blocking = new Set(
      await splitTaggingService.blockedBy(
        owner.id,
        people.map((x) => x.linkedUserId!),
      ),
    );
    const blocked = people.find((x) => blocking.has(x.linkedUserId!));
    if (blocked)
      throw new AppError(400, `${blocked.name} can't be shared with`);
    return people;
  }

  async #copyCategory(
    userId: number,
    rule: SelectRecurringRule,
    picked?: number,
  ) {
    if (picked) {
      const cat = await categoryService.ofType(userId, picked, rule.type);
      if (!cat.ok) throw new AppError(400, cat.message);
      return picked;
    }
    if (rule.type !== "debit") throw new AppError(400, "Pick a category");
    const match = await splitTaggingService.matchCategory(
      db,
      userId,
      rule.categoryId,
    );
    return (
      match?.categoryId ??
      (await db.transaction((tx) =>
        splitTaggingService.sharedCategoryId(tx, userId),
      ))
    );
  }

  /** Ends one share: a running copy pauses (theirs to resume or delete) and they're told why. */
  async #end(
    s: SelectRecurringShare,
    owner: Owner,
    title: string,
    why: EndReason,
  ) {
    await db.transaction(async (tx) => {
      if (s.copyRuleId)
        await tx
          .update(R)
          .set({ status: "paused", pausedAt: new Date() })
          .where(and(eq(R.id, s.copyRuleId), eq(R.status, "active")));
      await tx.delete(S).where(eq(S.id, s.id));
    });
    if (s.status === "declined") return;
    await notify(
      s.userId,
      s.id,
      "ended",
      `${ownerLabel(owner)} ${why === "deleted the rule" ? "deleted" : "stopped sharing"} "${title}"`,
      s.status === "accepted"
        ? "Your copy is paused and nothing more will be added. Resume or delete it in Recurring."
        : "The invitation was withdrawn.",
    );
  }

  async #tellOwner(
    share: SelectRecurringShare,
    userId: number,
    event: "declined" | "left",
    body: string,
  ) {
    const [rule] = await ruleQuery.execute({ id: share.ruleId });
    if (!rule) return;
    await notify(
      share.ownerId,
      share.id,
      event,
      `${await someone(userId)} ${event} "${await ruleTitle(rule)}"`,
      body,
    );
  }
}

export const recurringShareService = new RecurringShareService();
