import { db } from "$/db";
import type { SelectRecurringRule, SelectRecurringShare } from "$/db/schema";
import { AppError } from "$/lib/errors";
import { amountOf, formatAmount } from "$/lib/utils/money";
import { and, eq } from "drizzle-orm";

import { recurringService } from "./recurring-service";
import {
  hasSharesQuery,
  liveSharesOfRuleQuery,
  ownedPeopleQuery,
  R,
  S,
  shareOfCopyQuery,
  sharesOfPersonQuery,
  sharesOfRuleQuery,
  sharesOfRulesQuery,
  sourcesQuery,
} from "./recurring-share-queries";
import {
  dateText,
  FREQ_TEXT,
  notify,
  type Owner,
  ownerEditLines,
  ownerLabel,
  ruleTitle,
} from "./recurring-share-text";
import { splitTaggingService } from "./split-tagging-service";

export const OWNER_FIELDS = [
  "type",
  "amount",
  "frequency",
  "startDate",
  "endDate",
  "note",
] as const;

type ShareItem = { personId: number; amount: number; reinvite?: boolean };

type EndReason = "stopped sharing" | "deleted the rule" | "untagged you";

type PersonShares = Awaited<ReturnType<typeof sharesOfPersonQuery.execute>>;

const scaledShare = (share: number, before: number, after: number) =>
  Math.max(1, Math.round((share * after) / Math.max(1, before)));

class RecurringShareService {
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

  async endAllOf(owner: Owner, rule: SelectRecurringRule) {
    const shares = await sharesOfRuleQuery.execute({ ruleId: rule.id });
    if (!shares.length) return;
    const title = await ruleTitle(rule);
    for (const s of shares)
      await this.#end(s, owner, title, "deleted the rule");
  }

  ofPerson(ownerId: number, personId: number) {
    return sharesOfPersonQuery.execute({ ownerId, personId });
  }

  async endOfPerson(owner: Owner, rows: PersonShares) {
    for (const { share, rule } of rows)
      await this.#end(share, owner, await ruleTitle(rule), "untagged you");
  }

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
}

export const recurringShareService = new RecurringShareService();
