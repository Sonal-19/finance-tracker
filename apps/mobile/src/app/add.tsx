import { onColor } from "$/lib/utils/color-math";
import { router, Stack } from "expo-router";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { AddAttachments } from "@/components/add/add-attachments";
import { DetailsCard } from "@/components/add/details-card";
import { RestoredBanner } from "@/components/add/restored-banner";
import { SaveBar } from "@/components/add/save-bar";
import { useAddEntry } from "@/components/add/use-add-entry";
import { CategoryPicker } from "@/components/category-picker";
import { Segmented } from "@/components/native/segmented";
import { SheetHeader } from "@/components/sheet-header";
import { SymbolView } from "@/components/symbol";
import { showActionSheet } from "@/lib/action-sheet";
import { CURRENCY_SYMBOL } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { ANDROID, IOS } from "@/lib/platform";
import { rippleClip } from "@/lib/press";
import { canUseCamera } from "@/lib/receipt";

export default function AddScreen() {
  const {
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
  } = useAddEntry();

  return (
    <>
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
        nestedScrollEnabled
        onContentSizeChange={measure}
        automaticallyAdjustKeyboardInsets
        contentInsetAdjustmentBehavior="never"
      >
        {ANDROID ? (
          <SheetHeader
            title={title}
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
