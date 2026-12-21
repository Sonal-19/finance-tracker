import { Users } from "lucide-react";

import type { Txn } from "@/hooks/use-transactions";
import { ymd } from "@/lib/format";
import { useSplitSheet } from "@/stores/split-sheet-store";

/** "Split with friends": turns a saved expense into a split. */
export function SplitThisOffer({
  editing,
  close,
}: {
  editing: Txn;
  close: () => void;
}) {
  const openSplitNew = useSplitSheet((s) => s.openNew);
  return (
    <button
      type="button"
      onClick={() => {
        close();
        openSplitNew({
          fromTransaction: {
            id: editing.id,
            amount: editing.amount,
            date: ymd(editing.date),
            categoryId: editing.category.id,
            note: editing.note,
            categoryName: editing.category.name,
            accountId: editing.account.id,
            eventId: editing.event?.id ?? null,
            bookId: editing.book.id,
          },
        });
      }}
      className="flex w-full items-center gap-3 rounded-xl border border-dashed border-primary/50 bg-accent/50 p-3 text-left text-sm"
    >
      <Users className="size-5 shrink-0 text-primary" />
      <span className="flex-1">
        <b>Split with friends</b>
        <span className="block text-xs text-muted-foreground">
          Paid for others too? Share this bill and track who owes you.
        </span>
      </span>
    </button>
  );
}
