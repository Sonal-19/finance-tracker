import { useSelector } from "@tanstack/react-form";
import { format, subDays } from "date-fns";
import { useEffect, useRef } from "react";

import {
  isTxnReady,
  toTxnPayload,
  type TxnFormValues,
} from "@/_definitions/transaction.z";
import { confirm } from "@/components/common/confirm-dialog";
import { useAppForm } from "@/components/forms/app-form";
import { useActiveAccounts } from "@/hooks/use-accounts";
import { useActiveBooks, useBookScope } from "@/hooks/use-books";
import { useCategories } from "@/hooks/use-categories";
import {
  type Txn,
  type TxnType,
  useDeleteTransaction,
  useFxRate,
  useSaveTransaction,
} from "@/hooks/use-transactions";
import { todayStr } from "@/lib/format";
import { useOutbox } from "@/lib/offline/outbox";
import { useDraftStore } from "@/stores/draft-store";
import type { TxnPrefill } from "@/stores/txn-sheet-store";

import { useTxnStart } from "./use-txn-start";

export type TxnSheetValues = TxnFormValues & { files: File[] };

export type Props = {
  editing: Txn | null;
  defaultType: TxnType;
  prefill: TxnPrefill;
  close: () => void;
  restart: () => void;
};

export function useTransactionForm({
  editing,
  defaultType,
  prefill,
  close,
  restart,
}: Props) {
  const { data: categories = [] } = useCategories();
  const { defaultAccount } = useActiveAccounts();
  const { defaultBook } = useActiveBooks();
  const scope = useBookScope();
  const save = useSaveTransaction();
  const del = useDeleteTransaction();
  const online = useOutbox((s) => s.online);
  const putDraft = useDraftStore((s) => s.put);
  const clearDraft = useDraftStore((s) => s.clear);

  const draftKey = editing ? `txn:${editing.id}` : "txn:new";
  const base = editing ? String(editing.updatedAt) : undefined;

  const start = useTxnStart(editing, defaultType, prefill);
  // Late listener calls must not bring the draft back.
  const done = useRef(false);

  const writeDraft = ({ files, ...value }: TxnSheetValues) => {
    if (!done.current) putDraft(draftKey, { value, files, base });
  };

  const form = useAppForm({
    defaultValues: { ...start.values, files: start.files } as TxnSheetValues,
    listeners: { onChange: ({ formApi }) => writeDraft(formApi.state.values) },
    onSubmit: async ({ value }) => {
      if (value.categoryId === null) return;
      try {
        await save.mutateAsync({
          id: editing?.id,
          files: value.files,
          ...toTxnPayload(
            { ...value, categoryId: value.categoryId },
            {
              accountId: defaultAccount?.id,
              bookId: scope.bookId ?? defaultBook?.id,
            },
          ),
        });
      } catch {
        return;
      }
      done.current = true;
      clearDraft(draftKey);
      close();
    },
  });

  useEffect(() => {
    if (start.fresh) writeDraft(form.state.values);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [type, currency, date] = useSelector(
    form.store,
    (s) => [s.values.type, s.values.currency, s.values.date] as const,
  );
  const fx = useFxRate(currency, date);
  const ready = useSelector(form.store, (s) =>
    isTxnReady(s.values, fx.data?.rate),
  );
  const isCredit = type === "credit";
  const cats = categories.filter((c) => c.type === type);
  const today = todayStr();
  const yesterday = format(subDays(new Date(), 1), "yyyy-MM-dd");

  const startOver = () => {
    done.current = true;
    clearDraft(draftKey);
    restart();
  };

  const onDelete = async () => {
    if (!editing) return;
    const ok = await confirm({
      title: "Delete this transaction?",
      description: "You can undo right after deleting.",
      confirmText: "Delete",
      destructive: true,
    });
    if (ok)
      del.mutate(editing.id, {
        onSuccess: () => {
          done.current = true;
          clearDraft(draftKey);
          close();
        },
      });
  };
  return {
    defaultAccount,
    defaultBook,
    scope,
    online,
    start,
    form,
    date,
    ready,
    isCredit,
    cats,
    today,
    yesterday,
    startOver,
    onDelete,
  };
}
