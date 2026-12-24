import { db, type TX } from "$/db";
import type { SelectRecurringRule, SelectRecurringShare } from "$/db/schema";
import { AppError } from "$/lib/errors";
import { amountOf, formatAmount } from "$/lib/utils/money";
import { and, eq } from "drizzle-orm";

import { categoryService } from "./category-service";
import {
  incomingQuery,
  invitationQuery,
  R,
  ruleQuery,
  S,
} from "./recurring-share-queries";
import { FREQ_TEXT, notify, ruleTitle, someone } from "./recurring-share-text";
import { splitTaggingService } from "./split-tagging-service";

const INVITATION_NOT_FOUND = "Invitation not found";

async function copyCategory(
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

async function tellOwner(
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

class RecurringInviteService {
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

    const categoryId = await copyCategory(userId, rule, pick.categoryId);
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
    await tellOwner(
      row,
      userId,
      "declined",
      "They won't get your shared recurring entry. You can invite them again from Recurring → Share.",
    );
  }

  async leave(userId: number, copyRuleId: number) {
    const [row] = await db
      .update(S)
      .set({ status: "declined", decidedAt: new Date(), copyRuleId: null })
      .where(and(eq(S.copyRuleId, copyRuleId), eq(S.userId, userId)))
      .returning();
    if (!row) return;
    await tellOwner(
      row,
      userId,
      "left",
      "They deleted their copy of your shared recurring entry.",
    );
  }
}

export const recurringInviteService = new RecurringInviteService();
