import { type TX } from "$/db";
import {
  type OwnShareMode,
  type SelectSplit,
  transactionsTable as T,
} from "$/db/schema";
import { AppError } from "$/lib/errors";
import type { CreateSplit } from "$/lib/validations/split-validations";
import { eq } from "drizzle-orm";

import { accountService } from "./account-service";
import { bookService } from "./book-service";
import { categoryService } from "./category-service";
import { eventService } from "./event-service";
import { peopleService } from "./people-service";
import { splitGroupService } from "./split-group-service";
import { computeShares } from "./split-shares";
import { splitTaggingService } from "./split-tagging-service";
import { unique } from "./split-view";

export async function syncOwnShare(
  tx: TX,
  split: Pick<
    SelectSplit,
    | "id"
    | "userId"
    | "description"
    | "date"
    | "categoryId"
    | "accountId"
    | "eventId"
    | "bookId"
  > & { ownShare: OwnShareMode },
  myShare: number,
) {
  const accountId =
    split.accountId ?? (await accountService.defaultId(split.userId, tx));
  const bookId =
    split.bookId ?? (await bookService.defaultId(split.userId, tx));
  const [existing] = await tx
    .select()
    .from(T)
    .where(eq(T.splitId, split.id))
    .limit(1);
  const want =
    split.ownShare === "recorded" && myShare > 0 && split.categoryId !== null;
  if (!want) {
    if (existing) await tx.delete(T).where(eq(T.id, existing.id));
    return;
  }
  const values = {
    amount: myShare,
    categoryId: split.categoryId!,
    date: split.date,
    note: `Split: ${split.description}`,
    accountId,
    bookId,
    eventId: split.eventId,
  };
  if (existing) await tx.update(T).set(values).where(eq(T.id, existing.id));
  else
    await tx.insert(T).values({
      ...values,
      userId: split.userId,
      type: "debit",
      splitId: split.id,
    });
}

export async function prepareSplit(
  userId: number,
  body: Omit<CreateSplit, "clientId" | "fromTransactionId">,
) {
  const ids = unique([
    ...body.participants.map((x) => x.personId),
    body.paidByPersonId,
  ]);
  const owned = await peopleService.owned(userId, ids);
  if (owned.length !== ids.length)
    throw new AppError(400, "Unknown person in this split");
  const linked = unique(owned.map((x) => x.linkedUserId));
  if ((await splitTaggingService.blockedBy(userId, linked)).length)
    throw new AppError(
      400,
      "Someone in this split has blocked you from tagging them",
    );
  if (body.groupId && !(await splitGroupService.owned(userId, body.groupId)))
    throw new AppError(400, "Group not found");
  if (
    body.categoryId &&
    !(await categoryService.ownedDebit(userId, body.categoryId))
  )
    throw new AppError(400, "Pick an expense category");
  for (const r of [
    body.accountId
      ? await accountService.resolve(userId, body.accountId)
      : null,
    body.bookId ? await bookService.resolve(userId, body.bookId) : null,
    await eventService.resolve(userId, body.eventId),
  ])
    if (r && !r.ok) throw new AppError(400, r.message);

  const meIn = body.participants.some((x) => x.personId === null);
  if (body.paidByPersonId && !meIn)
    throw new AppError(
      400,
      "You're not part of this expense, so there's nothing to track",
    );
  if (
    !body.paidByPersonId &&
    !body.participants.some((x) => x.personId !== null)
  )
    throw new AppError(400, "Add at least one person to split with");
  const result = computeShares(body.total, body.method, body.participants);
  if (!result.ok) throw new AppError(400, result.message);
  return {
    shares: result.shares,
    myShare: result.shares.find((s) => s.personId === null)?.amount ?? 0,
  };
}
