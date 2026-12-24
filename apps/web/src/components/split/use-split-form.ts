import { useSelector } from "@tanstack/react-form";
import { useRef, useState } from "react";

import {
  blankSplit,
  keyOf,
  type SplitFormValues,
  splitProblem,
  splitValuesOf,
  toSplitPayload,
} from "@/_definitions/split.z";
import { confirm } from "@/components/common/confirm-dialog";
import { useAppForm } from "@/components/forms/app-form";
import { useActiveAccounts, useActiveEvent } from "@/hooks/use-accounts";
import { useActiveBooks, useBookScope } from "@/hooks/use-books";
import {
  useDeleteSplit,
  useSaveSplit,
  useSplit,
  useSplitGroups,
} from "@/hooks/use-splits";
import { fromAmount, ymd } from "@/lib/format";
import { getDraft, useDraftStore } from "@/stores/draft-store";
import type { SplitPrefill } from "@/stores/split-sheet-store";

export type Props = {
  editId: number | null;
  prefill: SplitPrefill;
  close: () => void;
  restart: () => void;
};

export function useSplitForm({
  editId,
  prefill,
  close,
  saved,
}: Props & { saved: ReturnType<typeof useSplit>["data"] | null }) {
  const { data: groups = [] } = useSplitGroups();
  const { defaultAccount } = useActiveAccounts();
  const activeEvent = useActiveEvent();
  const { defaultBook } = useActiveBooks();
  const scope = useBookScope();
  const save = useSaveSplit();
  const del = useDeleteSplit();
  const putDraft = useDraftStore((s) => s.put);
  const clearDraft = useDraftStore((s) => s.clear);

  const draftKey = editId ? `split:${editId}` : "split:new";
  const base = saved ? String(saved.updatedAt) : undefined;

  const [start] = useState(() => {
    const draft = getDraft<SplitFormValues>(draftKey);
    if (saved) {
      const values = splitValuesOf(saved);
      if (draft && draft.base === base)
        return {
          values: draft.value,
          restored: JSON.stringify(draft.value) !== JSON.stringify(values),
        };
      return { values, restored: false };
    }
    const fromPage =
      prefill.groupId || prefill.personId || prefill.fromTransaction;
    if (
      !fromPage &&
      draft &&
      (draft.value.description.trim() || draft.value.total)
    )
      return { values: draft.value, restored: true };
    const f = blankSplit();
    f.eventId = activeEvent?.id ?? null;
    f.bookId = scope.bookId ?? null;
    if (prefill.groupId) {
      const g = groups.find((x) => x.id === prefill.groupId);
      f.groupId = prefill.groupId;
      if (g) f.selected = ["me", ...g.members.map((m) => keyOf(m.id))];
    }
    if (prefill.personId) f.selected = ["me", keyOf(prefill.personId)];
    if (prefill.fromTransaction) {
      const t = prefill.fromTransaction;
      f.total = String(fromAmount(t.amount));
      f.date = ymd(t.date);
      f.categoryId = t.categoryId;
      f.description = t.note || t.categoryName;
      f.accountId = t.accountId;
      f.eventId = t.eventId;
      f.bookId = t.bookId;
    }
    return { values: f, restored: false };
  });
  // Late listener calls must not bring the draft back.
  const done = useRef(false);

  const form = useAppForm({
    defaultValues: start.values,
    listeners: {
      onChange: ({ formApi }) => {
        if (!done.current)
          putDraft(draftKey, { value: formApi.state.values, files: [], base });
      },
    },
    onSubmit: async ({ value }) => {
      if (splitProblem(value)) return;
      try {
        await save.mutateAsync({
          id: editId ?? undefined,
          ...toSplitPayload(value, prefill.fromTransaction?.id),
        });
      } catch {
        return;
      }
      done.current = true;
      clearDraft(draftKey);
      close();
    },
  });

  const [meIn, recordExpense, payer, date] = useSelector(
    form.store,
    (s) =>
      [
        s.values.selected.includes("me"),
        s.values.recordExpense,
        s.values.paidBy,
        s.values.date,
      ] as const,
  );

  const onDelete = async () => {
    if (!editId) return;
    const ok = await confirm({
      title: "Delete this split?",
      description:
        "Balances will be recalculated and your share is removed from your expenses.",
      confirmText: "Delete",
      destructive: true,
    });
    if (ok)
      del.mutate(editId, {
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
    clearDraft,
    draftKey,
    start,
    done,
    form,
    meIn,
    recordExpense,
    payer,
    date,
    onDelete,
  };
}
