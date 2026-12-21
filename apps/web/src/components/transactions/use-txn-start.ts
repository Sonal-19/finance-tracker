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

/**
 * Where an opening of the transaction sheet starts, fixed for the life of
 * the form: an unsaved draft (`restored`), the saved row, or a blank entry
 * from the prefill and the current defaults (`fresh`).
 */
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
      // Resume an unsaved edit only if the row hasn't changed since.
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
    // Opened from a specific page (prefill) starts fresh; otherwise resume.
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
      // The book being viewed in the header switcher, else the default one.
      bookId: prefill.bookId ?? scope.bookId ?? defaultBook?.id ?? null,
      // While an event is live, new entries are tagged to it (can be removed).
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
