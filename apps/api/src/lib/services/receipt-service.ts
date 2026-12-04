import { and, desc, eq, ilike, isNull } from "drizzle-orm";
import { db } from "$/db";
import {
  accountsTable,
  categoriesTable,
  type SelectCategory,
  transactionsTable,
} from "$/db/schema";
import { today } from "$/lib/utils/period";
import {
  normalizeWord,
  type ReceiptFields,
  readReceipt,
  receiptNote,
} from "$/lib/utils/receipt";
import { guessAccount, guessCategoryByWords } from "$/lib/utils/receipt-guess";
import { documentAiService } from "./document-ai-service";

/** "Like your last bill from X" when this shop was seen before, else the
 * category the receipt's words point to most. */
async function guessCategory(
  userId: number,
  f: ReceiptFields,
  text: string,
  categories: SelectCategory[],
): Promise<{ id: number; reason: string } | null> {
  const own = categories.filter((c) => c.type === f.type);
  if (f.merchant && f.merchant.value.length >= 3) {
    const like = `${f.merchant.value.slice(0, 40).replace(/[%_\\]/g, "\\$&")}%`;
    const [last] = await db
      .select({ categoryId: transactionsTable.categoryId })
      .from(transactionsTable)
      .where(
        and(
          eq(transactionsTable.userId, userId),
          eq(transactionsTable.type, f.type),
          ilike(transactionsTable.note, like),
          isNull(transactionsTable.splitId),
          isNull(transactionsTable.sharedSplitId),
        ),
      )
      .orderBy(desc(transactionsTable.date), desc(transactionsTable.id))
      .limit(1);
    if (last && own.some((c) => c.id === last.categoryId))
      return {
        id: last.categoryId,
        reason: `Same as your last bill from ${f.merchant.value}`,
      };
  }
  return guessCategoryByWords(f.type, text, categories);
}

/** OCR + reading + the user's own guesses, ready for the review screen. */
export async function scanReceipt(
  userId: number,
  data: Uint8Array,
  mimeType: string,
) {
  const started = Date.now();
  const page = await documentAiService.read(data, mimeType);
  const fields = readReceipt(page, today());
  const words = page.words.map((w) => ({ t: normalizeWord(w.text), b: w.box }));
  const text = words.map((w) => w.t).join(" ");

  const [categories, accounts] = await Promise.all([
    db.select().from(categoriesTable).where(eq(categoriesTable.userId, userId)),
    db.select().from(accountsTable).where(eq(accountsTable.userId, userId)),
  ]);
  const [category, account] = await Promise.all([
    guessCategory(userId, fields, text, categories),
    guessAccount(text, accounts),
  ]);

  return {
    /** the image's pixel size as read (upright) */
    width: page.width,
    height: page.height,
    /** quarter turns clockwise that make the photo as sent upright; the
     * boxes are already in that upright frame */
    turns: page.turns ?? 0,
    /** every word with its normalised box [left, top, right, bottom] */
    words,
    ...fields,
    note: receiptNote(fields),
    category,
    account,
    ms: Date.now() - started,
  };
}
export type ReceiptScan = Awaited<ReturnType<typeof scanReceipt>>;
