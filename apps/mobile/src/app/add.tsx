import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { openScan } from "@/components/account-needed";
import { AddAttachments } from "@/components/add/add-attachments";
import { DetailsCard } from "@/components/add/details-card";
import { useAddKeyboard } from "@/components/add/keyboard";
import { RestoredBanner } from "@/components/add/restored-banner";
import { SaveBar } from "@/components/add/save-bar";
import { type AddParams, useTxnDraft } from "@/components/add/use-txn-draft";
import { CategoryPicker } from "@/components/category-picker";
import { Segmented } from "@/components/native/segmented";
import { SymbolView } from "@/components/symbol";
import { SheetHeader } from "@/components/ui";
import { isLocalPdf, localPdfName } from "@/lib/attachments";
import { useActiveEvent } from "@/lib/events";
import { CURRENCY_SYMBOL, toAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { queueAttachment } from "@/lib/outbox";
import { ANDROID } from "@/lib/platform";
import {
  useCategories,
  useSaveTransaction,
  useTransaction,
} from "@/lib/queries";
import { canScan, forgetReceiptImage } from "@/lib/receipt";
import { useIsGuest } from "@/lib/session";
import { useSheetFit } from "@/lib/sheet-fit";
import { playSaved } from "@/lib/sounds";
import { useColors } from "@/lib/theme";
import { onColor } from "$/lib/utils/theme";

/**
 * Add / edit / duplicate a transaction. Opened as a sheet from the app, and
 * by deep link (`financetracker://add?type=debit&categoryId=3`) from the
 * widgets, Control Center, Live Activity, quick actions and Shortcuts.
 * The form lives in the draft store (`components/add/use-txn-draft.ts`).
 */
export default function AddScreen() {
  const c = useColors();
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

  // Events show here only while one is running (or on an entry that is
  // already tagged): never a "no event" choice. A new entry starts tagged
  // to the running event, like the web.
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
  // A category of the other type doesn't fit after switching.
  useEffect(() => {
    if (categoryId && cats.data && !options.some((o) => o.id === categoryId))
      setCategoryId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, categoryId, cats.data]);

  const paise = toAmount(amount);
  const canSave = paise > 0 && !!categoryId;

  const submit = () => {
    if (!categoryId || paise <= 0) {
      haptic("warning");
      return;
    }
    const id = save.save({
      id: editId || undefined,
      // A string at runtime (Eden `parseDate: false`), typed as Date.
      updatedAt:
        editId && source.data ? String(source.data.updatedAt) : undefined,
      type,
      amount: paise,
      categoryId,
      accountId: accountId ?? undefined,
      bookId: bookId ?? undefined,
      // Unchanged on an edit unless the switch was touched.
      eventId:
        eventId !== undefined
          ? eventId
          : editId
            ? undefined
            : (running?.id ?? undefined),
      date,
      note: note.trim() || null,
    });
    // Saved: drop the draft. Its photos now belong to the outbox (guests
    // can't attach, so theirs go).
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
    // Saved on the device; it goes to the server in the background.
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const tint = type === "credit" ? c.income : c.expense;
  // Android: a form taller than the sheet scrolls (see `lib/sheet-fit.ts`).
  const { ref: scrollRef, style: fitStyle, measure } = useSheetFit();
  const kb = useAddKeyboard(scrollRef, fitStyle);
  const verb = type === "credit" ? "Add income" : "Add expense";

  return (
    <>
      {/* The ScrollView must be the sheet's first view for formSheet sizing. */}
      <ScrollView
        ref={scrollRef}
        style={[{ backgroundColor: c.background }, kb.cap]}
        contentContainerStyle={[
          styles.body,
          kb.hidden ? { paddingBottom: 90 + kb.hidden } : null,
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        onContentSizeChange={measure}
        // Keeps the focused field above the keyboard and its toolbar.
        automaticallyAdjustKeyboardInsets
        contentInsetAdjustmentBehavior="automatic"
      >
        <SheetHeader
          title={editId ? "Edit transaction" : "New transaction"}
          // Android: Save is the big button below (and over the keyboard).
          onSave={ANDROID ? undefined : submit}
          canSave={canSave}
          accessory={
            !sourceId && !photos.length && canScan() ? (
              <Pressable
                hitSlop={10}
                onPress={() => {
                  haptic("tap");
                  openScan(undefined, "replace");
                }}
                accessibilityRole="button"
                accessibilityLabel="Scan a receipt"
              >
                <SymbolView
                  name="doc.text.viewfinder"
                  size={20}
                  tintColor={c.primary}
                />
              </Pressable>
            ) : null
          }
        />

        {draft.restored ? (
          <RestoredBanner onStartOver={draft.resetForm} />
        ) : null}

        <Segmented
          style={styles.segment}
          value={type}
          options={
            [
              { value: "debit", label: "Expense" },
              { value: "credit", label: "Income" },
            ] as const
          }
          onChange={(v) => set("type")(v as "debit" | "credit")}
        />

        <View style={styles.amountRow}>
          <Text style={[styles.rupee, { color: tint }]}>{CURRENCY_SYMBOL}</Text>
          <TextInput
            value={amount}
            onChangeText={(v) => set("amount")(v.replace(/[^0-9.]/g, ""))}
            placeholder="0"
            placeholderTextColor={c.muted}
            keyboardType="decimal-pad"
            autoFocus={!sourceId}
            style={[styles.amount, { color: tint }]}
            accessibilityLabel="Amount"
          />
        </View>

        <CategoryPicker
          categories={options}
          value={categoryId}
          onChange={setCategoryId}
          createType={type}
        />

        <DetailsCard
          type={type}
          accountId={accountId}
          onAccount={set("accountId")}
          bookId={bookId}
          onBook={set("bookId")}
          event={eventShown}
          eventOn={eventOn}
          onEvent={set("eventId")}
          date={date}
          onDate={set("date")}
        />

        {guest ? null : (
          <AddAttachments
            editId={editId}
            photos={photos}
            setPhotos={setPhotos}
          />
        )}

        <TextInput
          value={note}
          onChangeText={set("note")}
          placeholder="Note (optional)"
          placeholderTextColor={c.muted}
          maxLength={500}
          returnKeyType="done"
          onSubmitEditing={submit}
          // Last field: show it and Save above the keyboard's toolbar.
          onFocus={() => {
            kb.setNoteFocused(true);
            setTimeout(
              () => scrollRef.current?.scrollToEnd({ animated: true }),
              300,
            );
          }}
          onBlur={() => {
            kb.setNoteFocused(false);
          }}
          style={[
            styles.note,
            { backgroundColor: c.card, color: c.foreground },
          ]}
        />

        <Pressable
          onPress={submit}
          disabled={!canSave}
          style={({ pressed }) => [
            styles.save,
            {
              backgroundColor: tint,
              opacity: !canSave ? 0.45 : pressed ? 0.85 : 1,
            },
          ]}
        >
          <Text style={[styles.saveText, { color: onColor(tint) }]}>
            {editId ? "Save changes" : verb}
          </Text>
        </Pressable>
      </ScrollView>
      <SaveBar
        barStyle={kb.barStyle}
        kbUp={kb.kbUp}
        hidden={kb.hidden}
        canSave={canSave}
        tint={tint}
        label={editId ? "Save" : verb}
        onSave={submit}
      />
    </>
  );
}

const styles = StyleSheet.create({
  body: { padding: 20, paddingTop: 22, gap: 14, paddingBottom: 90 },
  segment: { width: "100%", height: 36 },
  amountRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
  },
  rupee: { fontSize: 40, fontWeight: "600", marginRight: 4 },
  amount: {
    fontSize: 56,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    minWidth: 80,
    textAlign: "center",
  },
  note: { borderRadius: 14, padding: 16, fontSize: 16 },
  save: {
    marginTop: 8,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
  },
  saveText: { fontSize: 17, fontWeight: "700" },
});
