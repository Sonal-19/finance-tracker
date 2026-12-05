import { DatePicker, Host, Picker, Text as SText } from "@expo/ui/swift-ui";
import { datePickerStyle, pickerStyle, tag } from "@expo/ui/swift-ui/modifiers";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { type ComponentRef, useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  useAnimatedKeyboard,
  useAnimatedStyle,
} from "react-native-reanimated";
import { openScan } from "@/components/account-needed";
import { AttachmentStrip } from "@/components/attachment-strip";
import { CategoryPicker } from "@/components/category-picker";
import { MenuRow } from "@/components/ui";
import {
  MAX_ATTACHMENTS,
  pickAttachment,
  rotateLocal,
  useAttachments,
  useDeleteAttachment,
  usePendingAttachments,
} from "@/lib/attachments";
import { useActiveEvent } from "@/lib/events";
import { CURRENCY_SYMBOL, fromAmount, toAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useBooks } from "@/lib/manage";
import { queueAttachment } from "@/lib/outbox";
import { cropLocalPhoto, cropSavedPhoto } from "@/lib/photo-crop";
import {
  useAccounts,
  useCategories,
  useSaveTransaction,
  useTransaction,
} from "@/lib/queries";
import { canScan, forgetReceiptImage } from "@/lib/receipt";
import { useIsGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";
import { onColor } from "$/lib/utils/theme";

type Params = {
  type?: string;
  categoryId?: string;
  amount?: string;
  note?: string;
  /** yyyy-MM-dd (from a scan). */
  date?: string;
  accountId?: string;
  /** Book to put it in (e.g. "Mark as paid" on a book). */
  bookId?: string;
  /** A scanned receipt photo to attach (Documents/receipts/…). */
  receipt?: string;
  /** Edit this transaction. */
  id?: string;
  /** Start from a copy of this one (dated today). */
  copy?: string;
};

const toYmd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromYmd = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1, 12);
};

/**
 * Add / edit / duplicate a transaction. Opened as a sheet from the app, and
 * by deep link (`financetracker://add?type=debit&categoryId=3`) from the
 * widgets, Control Center, Live Activity, quick actions and Shortcuts.
 */
export default function AddScreen() {
  const c = useColors();
  const p = useLocalSearchParams<Params>();
  const editId = Number(p.id) || 0;
  const sourceId = editId || Number(p.copy) || 0;
  const source = useTransaction(sourceId);
  const cats = useCategories();
  const accounts = useAccounts();
  const books = useBooks();
  const save = useSaveTransaction();

  const [type, setType] = useState<"debit" | "credit">(
    p.type === "credit" ? "credit" : "debit",
  );
  const [amount, setAmount] = useState(p.amount ?? "");
  const [categoryId, setCategoryId] = useState<number | null>(
    Number(p.categoryId) || null,
  );
  const [accountId, setAccountId] = useState<number | null>(
    Number(p.accountId) || null,
  );
  const [bookId, setBookId] = useState<number | null>(Number(p.bookId) || null);
  const [date, setDate] = useState(
    p.date && /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : toYmd(new Date()),
  );
  // Photos to attach when saved: the scanned receipt plus any picked here
  // (local JPEGs, already upright).
  const [photos, setPhotos] = useState<string[]>(p.receipt ? [p.receipt] : []);
  const photosRef = useRef(photos);
  photosRef.current = photos;
  const attached = useRef(false);
  // Photos that weren't saved with an entry are dropped.
  useEffect(
    () => () => {
      if (!attached.current)
        for (const u of photosRef.current) forgetReceiptImage(u);
    },
    [],
  );
  const guest = useIsGuest();
  const saved = useAttachments(guest ? 0 : editId);
  const uploading = usePendingAttachments(editId || -1);
  const removeSaved = useDeleteAttachment(editId);
  const fileCount =
    (saved.data?.length ?? 0) + uploading.length + photos.length;
  const addPhoto = async () => {
    if (fileCount >= MAX_ATTACHMENTS) return;
    Keyboard.dismiss();
    const uri = await pickAttachment();
    if (uri) {
      haptic("success");
      setPhotos((list) => [...list, uri]);
    }
  };
  const [note, setNote] = useState(p.note ?? "");
  const prefilled = useRef(false);

  // Events show here only while one is running (or on an entry that is
  // already tagged): never a "no event" choice. A new entry starts tagged
  // to the running event, like the web.
  const running = useActiveEvent();
  const [eventId, setEventId] = useState<number | null | undefined>(undefined);
  const tagged = source.data?.event ?? null;
  const eventShown = editId ? (tagged ?? running) : running;
  const eventOn =
    eventId !== undefined ? eventId !== null : editId ? !!tagged : !!running;

  // Edit / duplicate: fill the form once from the saved row.
  useEffect(() => {
    const t = source.data;
    if (!t || prefilled.current) return;
    prefilled.current = true;
    setType(t.type);
    setAmount(fromAmount(t.amount));
    setCategoryId(t.category.id);
    setAccountId(t.account.id);
    if (t.book) setBookId(t.book.id);
    setNote(t.note ?? "");
    if (editId) setDate(t.date);
  }, [source.data, editId]);

  const options = useMemo(
    () =>
      [...(cats.data ?? [])]
        .filter((x) => x.type === type)
        .sort((a, b) => b.txnCount - a.txnCount),
    [cats.data, type],
  );
  const active = (accounts.data?.accounts ?? []).filter(
    (a) => a.status === "active",
  );
  // Default first (the API orders books that way).
  const activeBooks = (books.data ?? []).filter((b) => b.status === "active");
  const defaultAccount = active.find((a) => a.defaultSince) ?? active[0];
  const defaultBook = activeBooks.find((b) => b.defaultSince) ?? activeBooks[0];

  // A category of the other type doesn't fit after switching.
  useEffect(() => {
    if (categoryId && cats.data && !options.some((o) => o.id === categoryId))
      setCategoryId(null);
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
    if (id !== null && photos.length) {
      attached.current = true;
      photos.forEach((uri, i) => {
        queueAttachment(
          id,
          uri,
          i === 0 && p.receipt ? "Receipt photo" : "Photo",
        );
      });
    }
    // Saved on the device; it goes to the server in the background.
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const tint = type === "credit" ? c.income : c.expense;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const keyboard = useAnimatedKeyboard();
  const barStyle = useAnimatedStyle(() => ({
    opacity: keyboard.height.value > 0 ? 1 : 0,
    transform: [{ translateY: -keyboard.height.value }],
  }));

  return (
    <>
      {/* The ScrollView must be the sheet's first view for formSheet sizing. */}
      <ScrollView
        ref={scroll}
        style={{ backgroundColor: c.background }}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        // Keeps the focused field above the keyboard and its toolbar.
        automaticallyAdjustKeyboardInsets
        contentInsetAdjustmentBehavior="automatic"
      >
        <View style={styles.header}>
          <Pressable hitSlop={12} onPress={() => router.back()}>
            <Text style={[styles.headerBtn, { color: c.primary }]}>Cancel</Text>
          </Pressable>
          <View style={styles.titleRow}>
            <Text style={[styles.headerTitle, { color: c.foreground }]}>
              {editId ? "Edit transaction" : "New transaction"}
            </Text>
            {!sourceId && !photos.length && canScan() ? (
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
            ) : null}
          </View>
          <Pressable hitSlop={12} onPress={submit} disabled={!canSave}>
            <Text
              style={[
                styles.headerBtn,
                styles.bold,
                { color: canSave ? c.primary : c.muted },
              ]}
            >
              Save
            </Text>
          </Pressable>
        </View>

        <Host style={styles.segment}>
          <Picker
            selection={type}
            onSelectionChange={(v) => {
              haptic("select");
              setType(v as "debit" | "credit");
            }}
            modifiers={[pickerStyle("segmented")]}
          >
            <SText modifiers={[tag("debit")]}>Expense</SText>
            <SText modifiers={[tag("credit")]}>Income</SText>
          </Picker>
        </Host>

        <View style={styles.amountRow}>
          <Text style={[styles.rupee, { color: tint }]}>{CURRENCY_SYMBOL}</Text>
          <TextInput
            value={amount}
            onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ""))}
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
        />

        <View style={[styles.form, { backgroundColor: c.card }]}>
          {active.length > 1 ? (
            <>
              <MenuRow
                label="Paid with"
                value={String(accountId ?? defaultAccount?.id ?? "")}
                options={active.map((a) => ({
                  value: String(a.id),
                  label: a.name,
                }))}
                onChange={(v) => setAccountId(Number(v))}
              />
              <View style={[styles.line, { backgroundColor: c.border }]} />
            </>
          ) : null}
          {activeBooks.length > 1 ? (
            <>
              <MenuRow
                label="Book"
                value={String(bookId ?? defaultBook?.id ?? "")}
                options={activeBooks.map((b) => ({
                  value: String(b.id),
                  label: b.name,
                }))}
                onChange={(v) => setBookId(Number(v))}
              />
              <View style={[styles.line, { backgroundColor: c.border }]} />
            </>
          ) : null}
          {eventShown ? (
            <>
              <View style={styles.formRow}>
                <Text
                  style={[styles.cardLabel, { color: c.foreground, flex: 1 }]}
                  numberOfLines={1}
                >
                  {eventShown.name}
                </Text>
                <Switch
                  value={eventOn}
                  onValueChange={(v) => {
                    haptic("select");
                    setEventId(v ? eventShown.id : null);
                  }}
                  accessibilityLabel={`Tag to ${eventShown.name}`}
                />
              </View>
              <View style={[styles.line, { backgroundColor: c.border }]} />
            </>
          ) : null}
          <View style={styles.formRow}>
            <Text style={[styles.cardLabel, { color: c.foreground }]}>
              Date
            </Text>
            <Host matchContents>
              <DatePicker
                selection={fromYmd(date)}
                range={{ end: new Date() }}
                displayedComponents={["date"]}
                onDateChange={(d) => {
                  haptic("select");
                  setDate(toYmd(d));
                }}
                modifiers={[datePickerStyle("compact")]}
              />
            </Host>
          </View>
        </View>

        {guest ? null : (
          <AttachmentStrip
            txnId={editId}
            saved={saved.data ?? []}
            local={[
              ...uploading.map((o) => ({
                key: o.opId,
                uri: o.uri,
                status: o.status,
              })),
              ...photos.map((uri) => ({ key: uri, uri })),
            ]}
            onAdd={() => void addPhoto()}
            onRemoveLocal={(key) => {
              if (!photos.includes(key)) return;
              forgetReceiptImage(key);
              setPhotos((list) => list.filter((u) => u !== key));
            }}
            onRotateLocal={async (key) => {
              if (!photos.includes(key)) return;
              haptic("tap");
              try {
                const turned = await rotateLocal(key);
                setPhotos((list) => list.map((u) => (u === key ? turned : u)));
              } catch {}
            }}
            onCropLocal={async (key) => {
              if (!photos.includes(key)) return;
              Keyboard.dismiss();
              const cropped = await cropLocalPhoto(key);
              if (!cropped) return;
              forgetReceiptImage(key);
              setPhotos((list) => list.map((u) => (u === key ? cropped : u)));
            }}
            onCropSaved={
              editId ? (a) => void cropSavedPhoto(editId, a) : undefined
            }
            onLongPressSaved={editId ? (a) => removeSaved(a.id) : undefined}
          />
        )}

        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Note (optional)"
          placeholderTextColor={c.muted}
          maxLength={500}
          returnKeyType="done"
          onSubmitEditing={submit}
          // Last field: show it and Save above the keyboard's toolbar.
          onFocus={() =>
            setTimeout(
              () => scroll.current?.scrollToEnd({ animated: true }),
              300,
            )
          }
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
            {editId
              ? "Save changes"
              : type === "credit"
                ? "Add income"
                : "Add expense"}
          </Text>
        </Pressable>
      </ScrollView>
      {/* Rides on top of the keyboard, so Save is always in reach. */}
      <Animated.View
        style={[
          styles.accessory,
          { backgroundColor: c.card, borderTopColor: c.border },
          barStyle,
        ]}
      >
        <Pressable hitSlop={10} onPress={() => Keyboard.dismiss()}>
          <Text style={[styles.headerBtn, { color: c.primary }]}>Done</Text>
        </Pressable>
        <Pressable
          onPress={submit}
          disabled={!canSave}
          style={[
            styles.accessorySave,
            { backgroundColor: tint, opacity: canSave ? 1 : 0.45 },
          ]}
        >
          <Text style={[styles.saveText, { color: onColor(tint) }]}>
            {editId ? "Save" : type === "credit" ? "Add income" : "Add expense"}
          </Text>
        </Pressable>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4,
  },
  headerTitle: { fontSize: 17, fontWeight: "600" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  flex: { flex: 1 },
  receipt: {
    borderRadius: 14,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  receiptThumb: { width: 44, height: 58, borderRadius: 6 },
  headerBtn: { fontSize: 17 },
  bold: { fontWeight: "700" },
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
  form: { borderRadius: 14, overflow: "hidden" },
  formRow: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  line: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  cardLabel: { fontSize: 16 },
  note: { borderRadius: 14, padding: 16, fontSize: 16 },
  save: {
    marginTop: 8,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
  },
  accessory: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  accessorySave: {
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  saveText: { color: "#fff", fontSize: 17, fontWeight: "700" },
});
