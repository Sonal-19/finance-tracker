import { onColor } from "$/lib/utils/theme";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useEffect, useMemo } from "react";
import {
  Keyboard,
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
import { showActionSheet } from "@/lib/action-sheet";
import { isLocalPdf, localPdfName } from "@/lib/attachments";
import { useActiveEvent } from "@/lib/events";
import { CURRENCY_SYMBOL, toAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { queueAttachment } from "@/lib/outbox";
import { ANDROID, IOS } from "@/lib/platform";
import { rippleClip, useRipple } from "@/lib/press";
import {
  useCategories,
  useSaveTransaction,
  useTransaction,
} from "@/lib/queries";
import { canScan, canUseCamera, forgetReceiptImage } from "@/lib/receipt";
import { useSaveGuard } from "@/lib/save-guard";
import { useIsGuest } from "@/lib/session";
import { useSheetFit } from "@/lib/sheet-fit";
import { playSaved } from "@/lib/sounds";
import { useColors } from "@/lib/theme";

/**
 * Add / edit / duplicate a transaction. Opened as a sheet from the app, and
 * by deep link (`financetracker://add?type=debit&categoryId=3`) from the
 * widgets, Control Center, Live Activity, quick actions and Shortcuts.
 * The form lives in the draft store (`components/add/use-txn-draft.ts`).
 */
export default function AddScreen() {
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
  // Save stays tappable: with something missing it says so and goes there.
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

  const title = editId ? "Edit transaction" : "New transaction";
  // iPhone: the glass nav bar floats over the form (see `_layout.tsx`).
  const headerHeight = useHeaderHeight();
  const canScanHere = !sourceId && !photos.length && canScan();
  /** The scan takes this sheet's place once a photo is picked. */
  const scanInstead = (source: "camera" | "photos") => {
    haptic("tap");
    void openScan({ source }, "replace");
  };

  return (
    <>
      {/* iPhone: the sheet's own nav bar (title and look set where the
          sheet is declared, `_layout.tsx`; options set from in here are
          ignored for this sheet). ✕ closes (the draft is kept), the scan,
          and ✓ saves (filled in the entry's colour once it can). Android
          keeps `SheetHeader`'s Material bar. */}
      {IOS ? (
        <>
          <Stack.Toolbar placement="left">
            <Stack.Toolbar.Button
              icon="xmark"
              accessibilityLabel="Cancel"
              onPress={() => router.back()}
            />
          </Stack.Toolbar>
          <Stack.Toolbar placement="right">
            <Stack.Toolbar.Menu
              hidden={!canScanHere}
              icon="doc.text.viewfinder"
              tintColor={c.primary}
              accessibilityLabel="Scan a receipt"
            >
              {canUseCamera() ? (
                <Stack.Toolbar.MenuAction
                  icon="doc.viewfinder"
                  onPress={() => scanInstead("camera")}
                >
                  Scan with camera
                </Stack.Toolbar.MenuAction>
              ) : null}
              <Stack.Toolbar.MenuAction
                icon="photo.on.rectangle"
                onPress={() => scanInstead("photos")}
              >
                Choose a photo
              </Stack.Toolbar.MenuAction>
            </Stack.Toolbar.Menu>
            <Stack.Toolbar.Button
              icon="checkmark"
              variant="prominent"
              tintColor={tint}
              accessibilityLabel={editId ? "Save changes" : verb}
              onPress={submit}
            />
          </Stack.Toolbar>
        </>
      ) : null}
      {/* The ScrollView must be the sheet's first view for formSheet sizing. */}
      <ScrollView
        ref={scrollRef}
        style={[{ backgroundColor: c.background }, kb.cap]}
        contentContainerStyle={[
          styles.body,
          IOS ? { paddingTop: headerHeight + 12 } : null,
          kb.hidden ? { paddingBottom: 90 + kb.hidden } : null,
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        // Android: lets the bottom sheet hand a downward drag to this list
        // first (scroll back to the header), then close (see SheetScrollView).
        nestedScrollEnabled
        onContentSizeChange={measure}
        // Keeps the focused field above the keyboard and its toolbar.
        automaticallyAdjustKeyboardInsets
        // Padded by the header height above instead: inside a form sheet
        // the automatic inset opened the form scrolled under the bar.
        contentInsetAdjustmentBehavior="never"
      >
        {ANDROID ? (
          <SheetHeader
            title={title}
            // Save is the big button below (and over the keyboard).
            accessory={
              canScanHere ? (
                <Pressable
                  android_ripple={iconRipple}
                  hitSlop={10}
                  onPress={() => {
                    haptic("tap");
                    if (!canUseCamera()) return scanInstead("photos");
                    showActionSheet(
                      {
                        title: "Scan a receipt",
                        options: [
                          "Scan with camera",
                          "Choose a photo",
                          "Cancel",
                        ],
                        cancelButtonIndex: 2,
                      },
                      (i) => {
                        if (i === 0) scanInstead("camera");
                        else if (i === 1) scanInstead("photos");
                      },
                    );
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
        ) : null}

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
            ref={guard.ref("amount")}
            value={amount}
            onChangeText={(v) => set("amount")(v.replace(/[^0-9.]/g, ""))}
            placeholder="0"
            placeholderTextColor={
              guard.error("amount", missing) ? c.expense : c.muted
            }
            keyboardType="decimal-pad"
            autoFocus={!sourceId}
            style={[styles.amount, { color: tint }]}
            accessibilityLabel="Amount"
          />
        </View>

        {guard.error("category", missing) ? (
          <Text style={[styles.need, { color: c.expense }]}>
            {guard.error("category", missing)}
          </Text>
        ) : null}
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

        {/* iPhone saves from the nav bar (✓) and the keyboard bar. On Android
            the keyboard's own bar has Save while it's up: never both. */}
        {ANDROID && !kb.kbUp ? (
          <Pressable
            onPress={submit}
            android_ripple={ripple}
            style={[styles.save, rippleClip, { backgroundColor: tint }]}
          >
            <Text style={[styles.saveText, { color: onColor(tint) }]}>
              {editId ? "Save changes" : verb}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
      <SaveBar
        barStyle={kb.barStyle}
        kbUp={kb.kbUp}
        hidden={kb.hidden}
        tint={tint}
        label={editId ? "Save" : verb}
        onSave={submit}
      />
    </>
  );
}

const styles = StyleSheet.create({
  need: { fontSize: 13, marginHorizontal: 4 },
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
