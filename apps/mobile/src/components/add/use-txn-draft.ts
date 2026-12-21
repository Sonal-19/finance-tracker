import { useEffect, useRef, useState } from "react";

import { getDraft, useDraft, useDraftStore } from "@/lib/drafts";
import { fromAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import type { useTransaction } from "@/lib/queries";
import { forgetReceiptImage } from "@/lib/receipt";
import { useLatest } from "@/lib/use-latest";
import { toYmd } from "@/lib/ymd";

export type AddParams = {
  type?: string;
  categoryId?: string;
  amount?: string;
  note?: string;
  /** yyyy-MM-dd (from a scan). */
  date?: string;
  accountId?: string;
  /** Book to put it in (e.g. "Mark as paid" on a book). */
  bookId?: string;
  /** A scanned receipt photo, or a PDF shared in, to attach
   * (Documents/receipts/…). */
  receipt?: string;
  /** Edit this transaction. */
  id?: string;
  /** Start from a copy of this one (dated today). */
  copy?: string;
};

/** The form as kept in the draft store. */
export type TxnForm = {
  type: "debit" | "credit";
  amount: string;
  categoryId: number | null;
  accountId: number | null;
  bookId: number | null;
  date: string;
  note: string;
  /** Unset = untouched (new entries follow the running event). */
  eventId?: number | null;
  /** Local JPEGs to attach on save (Documents/receipts/…). */
  photos: string[];
};

type Source = ReturnType<typeof useTransaction>["data"];

const isDirty = (f: TxnForm) =>
  !!f.amount || !!f.note.trim() || f.photos.length > 0 || f.categoryId !== null;

/**
 * The add sheet's form, living in the draft store (`lib/drafts.ts`) like
 * the web's: swiping the sheet away, the app being killed or a restart
 * keeps everything typed and picked. `restored` says a draft came back
 * ("Start over" = `resetForm`); saving calls `clear`.
 */
export function useTxnDraft(p: AddParams, source: Source) {
  const editId = Number(p.id) || 0;
  const sourceId = editId || Number(p.copy) || 0;
  const draftKey = editId ? `txn:${editId}` : "txn:new";
  // Opened with something to fill in (scan, deep link, duplicate): start
  // from that, not from an old draft. `type` alone (the + buttons) resumes.
  const prefill = !!(
    p.amount ||
    p.note ||
    p.receipt ||
    p.categoryId ||
    p.date ||
    p.accountId ||
    p.bookId ||
    p.copy
  );
  const fresh = (): TxnForm => ({
    type: p.type === "credit" ? "credit" : "debit",
    amount: p.amount ?? "",
    categoryId: Number(p.categoryId) || null,
    accountId: Number(p.accountId) || null,
    bookId: Number(p.bookId) || null,
    date:
      p.date && /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : toYmd(new Date()),
    note: p.note ?? "",
    // The scanned receipt plus any picked here (local JPEGs, upright).
    photos: p.receipt ? [p.receipt] : [],
  });
  const putDraft = useDraftStore((s) => s.put);
  const clearDraft = useDraftStore((s) => s.clear);
  /** Replace the draft, deleting photos only the old one had. */
  const startOver = (value: TxnForm, base?: string) => {
    const old = getDraft<TxnForm>(draftKey)?.value;
    for (const u of old?.photos ?? [])
      if (!value.photos.includes(u)) forgetReceiptImage(u);
    putDraft(draftKey, { value, base });
  };
  /** The sheet reopened with unsaved input from before. */
  const [restored, setRestored] = useState(() => {
    if (editId) return false; // decided once the row is loaded
    const d = getDraft<TxnForm>(draftKey);
    if (d && !prefill && isDirty(d.value)) return true;
    // Runs before `useDraft` below reads the store, so no flash of the old
    // draft. (Copies are filled in once their source row is loaded.)
    startOver(fresh());
    return false;
  });
  const { value: form, setValue: setForm } = useDraft<TxnForm>(
    draftKey,
    fresh(),
  );
  /** A setter for one field (value or updater). */
  const set =
    <K extends keyof TxnForm>(k: K) =>
    (v: TxnForm[K] | ((prev: TxnForm[K]) => TxnForm[K])) =>
      setForm((f) => ({
        ...f,
        [k]:
          typeof v === "function"
            ? (v as (x: TxnForm[K]) => TxnForm[K])(f[k])
            : v,
      }));

  // Edit / duplicate: fill the form once from the saved row. An unsaved
  // edit is resumed only if the row hasn't changed since.
  const formOf = (t: NonNullable<Source>): TxnForm => ({
    type: t.type,
    amount: fromAmount(t.amount),
    categoryId: t.category.id,
    accountId: t.account.id,
    bookId: t.book?.id ?? null,
    date: editId ? t.date : toYmd(new Date()),
    note: t.note ?? "",
    photos: [],
  });
  const prefilled = useRef(false);
  useEffect(() => {
    const t = source;
    if (!t || prefilled.current) return;
    prefilled.current = true;
    if (editId) {
      const base = String(t.updatedAt);
      const d = getDraft<TxnForm>(draftKey);
      if (d && d.base === base) {
        // An effect on purpose: the rest writes the draft store and drops
        // replaced receipt photos, which can't happen during render.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setRestored(JSON.stringify(d.value) !== JSON.stringify(formOf(t)));
        return;
      }
      startOver(formOf(t), base);
    } else startOver(formOf(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, editId]);

  const resetForm = () => {
    haptic("tap");
    if (editId && source) startOver(formOf(source), String(source.updatedAt));
    else if (sourceId && source) startOver(formOf(source));
    else startOver({ ...fresh(), photos: [] });
    setRestored(false);
  };

  // An edit opened and left untouched needs no draft.
  const sourceRef = useLatest(source);
  useEffect(
    () => () => {
      const t = sourceRef.current;
      const d = getDraft<TxnForm>(draftKey);
      if (
        editId &&
        t &&
        d &&
        JSON.stringify(d.value) === JSON.stringify(formOf(t))
      )
        clearDraft(draftKey);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return {
    editId,
    sourceId,
    form,
    set,
    restored,
    resetForm,
    clear: () => clearDraft(draftKey),
  };
}
