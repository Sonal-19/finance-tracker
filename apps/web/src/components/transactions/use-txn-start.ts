import { useState } from "react";

import {
  isTxnDirty,
  type TxnFormValues,
  txnValuesOf,
} from "@/_definitions/transaction.z";
import { useActiveAccounts, useActiveEvent } from "@/hooks/use-accounts";
import { useActiveBooks, useBookScope } from "@/hooks/use-books";
import { useCategories } from "@/hooks/use-categories";
import type { Txn, TxnType } from "@/hooks/use-transactions";
import { fromAmount, todayStr } from "@/lib/format";
import { getDraft } from "@/stores/draft-store";
import type { TxnPrefill } from "@/stores/txn-sheet-store";

export function useTxnStart(
  editing: Txn | null,
  defaultType: TxnType,
  prefill: TxnPrefill,
) {
  const { data: categories = [] } = useCategories();
  const { defaultAccount } = useActiveAccounts();
  const activeEvent = useActiveEvent();
  const { defaultBook } = useActiveBooks();
  const scope = useBookScope();
  const draftKey = editing ? `txn:${editing.id}` : "txn:new";
  const base = editing ? String(editing.updatedAt) : undefined;

  const [start] = useState(() => {
    const draft = getDraft<TxnFormValues>(draftKey);
    if (editing) {
      const saved = txnValuesOf(editing);
      if (draft && draft.base === base)
        return {
          values: draft.value,
          files: draft.files,
          restored:
            JSON.stringify(draft.value) !== JSON.stringify(saved) ||
            draft.files.length > 0,
          fresh: false,
        };
      return { values: saved, files: [], restored: false, fresh: false };
    }
    if (
      draft &&
      !Object.keys(prefill).length &&
      (isTxnDirty(draft.value) || draft.files.length)
    )
      return {
        values: draft.value,
        files: draft.files,
        restored: true,
        fresh: false,
      };
    const blank: TxnFormValues = {
      type: defaultType,
      amount: prefill.amount ? String(fromAmount(prefill.amount)) : "",
      categoryId:
        prefill.categoryId ??
        categories.find(
          (c) => c.type === defaultType && c.name === prefill.categoryName,
        )?.id ??
        null,
      date: prefill.date ?? todayStr(),
      note: prefill.note ?? "",
      currency: prefill.currency ?? "INR",
      fxRate: "",
      accountId: prefill.accountId ?? defaultAccount?.id ?? null,
      bookId: prefill.bookId ?? scope.bookId ?? defaultBook?.id ?? null,
      eventId: prefill.eventId ?? activeEvent?.id ?? null,
    };
    return {
      values: blank,
      files: prefill.files ?? [],
      restored: false,
      fresh: true,
    };
  });
  return start;
}
