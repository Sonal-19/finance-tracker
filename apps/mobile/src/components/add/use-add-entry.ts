import { router, useLocalSearchParams } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useEffect, useMemo } from "react";
import { Keyboard } from "react-native";

import { openScan } from "@/components/account-needed";
import { useAddKeyboard } from "@/components/add/keyboard";
import { type AddParams, useTxnDraft } from "@/components/add/use-txn-draft";
import { isLocalPdf, localPdfName } from "@/lib/attachments";
import { useActiveEvent } from "@/lib/events";
import { toAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { queueAttachment } from "@/lib/outbox";
import { useRipple } from "@/lib/press";
import {
  useCategories,
  useSaveTransaction,
  useTransaction,
} from "@/lib/queries";
import { canScan, forgetReceiptImage } from "@/lib/receipt";
import { useSaveGuard } from "@/lib/save-guard";
import { useIsGuest } from "@/lib/session";
import { useSheetFit } from "@/lib/sheet-fit";
import { playSaved } from "@/lib/sounds";
import { useColors } from "@/lib/theme";

export function useAddEntry() {
  const c = useColors();
  const iconRipple = useRipple({ borderless: true });
  const ripple = useRipple();
  const p = useLocalSearchParams<AddParams>();
  const source = useTransaction(Number(p.id) || Number(p.copy) || 0);
  const draft = useTxnDraft(p, source.data);
  const { editId, sourceId, form, set } = draft;
  const { type, amount, categoryId, accountId, bookId, date, note, photos } =
    form;
  const setCategoryId = set("categoryId");
  const setPhotos = set("photos");
  const cats = useCategories();
  const save = useSaveTransaction();
  const guest = useIsGuest();

  const running = useActiveEvent();
  const tagged = source.data?.event ?? null;
  const eventShown = editId ? (tagged ?? running) : running;
  const eventId = form.eventId;
  const eventOn =
    eventId !== undefined ? eventId !== null : editId ? !!tagged : !!running;

  const options = useMemo(
    () =>
      [...(cats.data ?? [])]
        .filter((x) => x.type === type)
        .sort((a, b) => b.txnCount - a.txnCount),
    [cats.data, type],
  );
  useEffect(() => {
    if (categoryId && cats.data && !options.some((o) => o.id === categoryId))
      setCategoryId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, categoryId, cats.data]);

  const paise = toAmount(amount);
  const guard = useSaveGuard();
  const missing =
    paise <= 0
      ? guard.need("amount", "Add an amount")
      : !categoryId
        ? guard.need("category", "Pick a category", () => Keyboard.dismiss())
        : null;

  const submit = () => {
    if (!guard.ok(missing) || !categoryId) return;
    const id = save.save({
      id: editId || undefined,
      updatedAt:
        editId && source.data ? String(source.data.updatedAt) : undefined,
      type,
      amount: paise,
      categoryId,
      accountId: accountId ?? undefined,
      bookId: bookId ?? undefined,
      eventId:
        eventId !== undefined
          ? eventId
          : editId
            ? undefined
            : (running?.id ?? undefined),
      date,
      note: note.trim() || null,
    });
    if (id === null) for (const u of photos) forgetReceiptImage(u);
    draft.clear();
    if (!editId) playSaved(type);
    if (id !== null && photos.length) {
      photos.forEach((uri, i) => {
        queueAttachment(
          id,
          uri,
          isLocalPdf(uri)
            ? localPdfName(uri)
            : i === 0 && p.receipt
              ? "Receipt photo"
              : "Photo",
        );
      });
    }
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const tint = type === "credit" ? c.income : c.expense;
  const { ref: scrollRef, style: fitStyle, measure } = useSheetFit();
  const kb = useAddKeyboard(scrollRef, fitStyle);
  const verb = type === "credit" ? "Add income" : "Add expense";

  const title = editId ? "Edit transaction" : "New transaction";
  const headerHeight = useHeaderHeight();
  const canScanHere = !sourceId && !photos.length && canScan();
  const scanInstead = (source: "camera" | "photos") => {
    haptic("tap");
    void openScan({ source }, "replace");
  };
  return {
    c,
    iconRipple,
    ripple,
    draft,
    editId,
    sourceId,
    set,
    type,
    amount,
    categoryId,
    accountId,
    bookId,
    date,
    note,
    photos,
    setCategoryId,
    setPhotos,
    guest,
    eventShown,
    eventOn,
    options,
    guard,
    missing,
    submit,
    tint,
    scrollRef,
    measure,
    kb,
    verb,
    title,
    headerHeight,
    canScanHere,
    scanInstead,
  };
}
