import { router, useLocalSearchParams } from "expo-router";
import { type ComponentRef, useEffect, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  useAnimatedKeyboard,
  useAnimatedStyle,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { openScan } from "@/components/account-needed";
import { AttachmentStrip } from "@/components/attachment-strip";
import { CategoryPicker } from "@/components/category-picker";
import { DateField } from "@/components/native/date-field";
import { Segmented } from "@/components/native/segmented";
import { NativeSwitch } from "@/components/native/switch";
import { SymbolView } from "@/components/symbol";
import { MenuRow, SheetHeader } from "@/components/ui";
import {
  isLocalPdf,
  localPdfName,
  MAX_ATTACHMENTS,
  pickAttachment,
  rotateLocal,
  useAttachments,
  useDeleteAttachment,
  usePendingAttachments,
} from "@/lib/attachments";
import { getDraft, useDraft, useDraftStore } from "@/lib/drafts";
import { useActiveEvent } from "@/lib/events";
import { CURRENCY_SYMBOL, fromAmount, toAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useBooks } from "@/lib/manage";
import { queueAttachment } from "@/lib/outbox";
import { canCrop, cropLocalPhoto, cropSavedPhoto } from "@/lib/photo-crop";
import { ANDROID } from "@/lib/platform";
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
  /** A scanned receipt photo, or a PDF shared in, to attach
   * (Documents/receipts/…). */
  receipt?: string;
  /** Edit this transaction. */
  id?: string;
  /** Start from a copy of this one (dated today). */
  copy?: string;
};

/** The form as kept in the draft store. */
type Form = {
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

const isDirty = (f: Form) =>
  !!f.amount || !!f.note.trim() || f.photos.length > 0 || f.categoryId !== null;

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

  // The whole form lives in the draft store (`lib/drafts.ts`), like the
  // web's: swiping the sheet away, the app being killed or a restart keeps
  // everything typed and picked. "Start over" (shown when a draft came back)
  // resets it; saving clears it.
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
  const fresh = (): Form => ({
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
  const startOver = (value: Form, base?: string) => {
    const old = getDraft<Form>(draftKey)?.value;
    for (const u of old?.photos ?? [])
      if (!value.photos.includes(u)) forgetReceiptImage(u);
    putDraft(draftKey, { value, base });
  };
  /** The sheet reopened with unsaved input from before. */
  const [restored, setRestored] = useState(() => {
    if (editId) return false; // decided once the row is loaded
    const d = getDraft<Form>(draftKey);
    if (d && !prefill && isDirty(d.value)) return true;
    // Runs before `useDraft` below reads the store, so no flash of the old
    // draft. (Copies are filled in once their source row is loaded.)
    startOver(fresh());
    return false;
  });
  const { value: form, setValue: setForm } = useDraft<Form>(draftKey, fresh());
  const set =
    <K extends keyof Form>(k: K) =>
    (v: Form[K] | ((prev: Form[K]) => Form[K])) =>
      setForm((f) => ({
        ...f,
        [k]: typeof v === "function" ? (v as (x: Form[K]) => Form[K])(f[k]) : v,
      }));
  const { type, amount, categoryId, accountId, bookId, date, note, photos } =
    form;
  const setType = set("type");
  const setAmount = set("amount");
  const setCategoryId = set("categoryId");
  const setAccountId = set("accountId");
  const setBookId = set("bookId");
  const setDate = set("date");
  const setNote = set("note");
  const setPhotos = set("photos");
  const eventId = form.eventId;
  const setEventId = set("eventId");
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
  const prefilled = useRef(false);

  // Events show here only while one is running (or on an entry that is
  // already tagged): never a "no event" choice. A new entry starts tagged
  // to the running event, like the web.
  const running = useActiveEvent();
  const tagged = source.data?.event ?? null;
  const eventShown = editId ? (tagged ?? running) : running;
  const eventOn =
    eventId !== undefined ? eventId !== null : editId ? !!tagged : !!running;

  // Edit / duplicate: fill the form once from the saved row. An unsaved
  // edit is resumed only if the row hasn't changed since.
  const formOf = (t: NonNullable<typeof source.data>): Form => ({
    type: t.type,
    amount: fromAmount(t.amount),
    categoryId: t.category.id,
    accountId: t.account.id,
    bookId: t.book?.id ?? null,
    date: editId ? t.date : toYmd(new Date()),
    note: t.note ?? "",
    photos: [],
  });
  useEffect(() => {
    const t = source.data;
    if (!t || prefilled.current) return;
    prefilled.current = true;
    if (editId) {
      const base = String(t.updatedAt);
      const d = getDraft<Form>(draftKey);
      if (d && d.base === base) {
        setRestored(JSON.stringify(d.value) !== JSON.stringify(formOf(t)));
        return;
      }
      startOver(formOf(t), base);
    } else startOver(formOf(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source.data, editId]);

  const resetForm = () => {
    haptic("tap");
    if (editId && source.data)
      startOver(formOf(source.data), String(source.data.updatedAt));
    else if (sourceId && source.data) startOver(formOf(source.data));
    else startOver({ ...fresh(), photos: [] });
    setRestored(false);
  };

  // An edit opened and left untouched needs no draft.
  const formRef = useRef(form);
  formRef.current = form;
  const sourceRef = useRef(source.data);
  sourceRef.current = source.data;
  useEffect(
    () => () => {
      const t = sourceRef.current;
      const d = getDraft<Form>(draftKey);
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
    // Saved: drop the draft. Its photos now belong to the outbox (guests
    // can't attach, so theirs go).
    if (id === null) for (const u of photos) forgetReceiptImage(u);
    clearDraft(draftKey);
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
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // iOS: the Done / Save bar rides on the keyboard (Reanimated, frame by
  // frame) and `automaticallyAdjustKeyboardInsets` keeps fields in view.
  const keyboard = useAnimatedKeyboard();
  const barStyle = useAnimatedStyle(() =>
    ANDROID
      ? {}
      : {
          opacity: keyboard.height.value > 0 ? 1 : 0,
          transform: [{ translateY: -keyboard.height.value }],
        },
  );
  // Android: the sheet fits its content and react-native-screens slides it
  // up by the keyboard's height less the nav bar, so its foot stays under
  // the keyboard (`hidden`) and a form taller than the space left can't
  // scroll (Reanimated also reads 0 inside the sheet). While the keyboard
  // is up the form is capped to the space above it (it scrolls) and the
  // Done / Save bar and the last field are lifted clear of the keyboard.
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [androidKb, setAndroidKb] = useState({ height: 0, top: 0 });
  const noteFocused = useRef(false);
  useEffect(() => {
    if (!ANDROID) return;
    const show = Keyboard.addListener("keyboardDidShow", (e) => {
      setAndroidKb({
        height: e.endCoordinates.height,
        top: e.endCoordinates.screenY,
      });
      if (noteFocused.current)
        setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    });
    const hide = Keyboard.addListener("keyboardDidHide", () =>
      setAndroidKb({ height: 0, top: 0 }),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const kbUp = ANDROID && androidKb.height > 0;
  const sheetBottom = win.height - androidKb.height + insets.bottom;
  const hidden = kbUp ? Math.max(0, sheetBottom - androidKb.top) : 0;
  // The sheet keeps a strip under the status bar.
  const androidCap = kbUp ? { maxHeight: sheetBottom - insets.top - 24 } : null;

  return (
    <>
      {/* The ScrollView must be the sheet's first view for formSheet sizing. */}
      <ScrollView
        ref={scroll}
        style={[{ backgroundColor: c.background }, androidCap]}
        contentContainerStyle={[
          styles.body,
          hidden ? { paddingBottom: 90 + hidden } : null,
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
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

        {restored ? (
          <View style={[styles.restored, { backgroundColor: c.card }]}>
            <SymbolView
              name="arrow.counterclockwise"
              size={16}
              tintColor={c.primary}
            />
            <Text
              style={[styles.restoredText, { color: c.muted }]}
              numberOfLines={1}
            >
              Picked up where you left off.
            </Text>
            <Pressable
              hitSlop={10}
              onPress={resetForm}
              accessibilityRole="button"
            >
              <Text style={[styles.restoredBtn, { color: c.primary }]}>
                Start over
              </Text>
            </Pressable>
          </View>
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
          onChange={(v) => {
            setType(v as "debit" | "credit");
          }}
        />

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
                <NativeSwitch
                  value={eventOn}
                  onChange={(v) => {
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
            <DateField
              value={fromYmd(date)}
              max={new Date()}
              onChange={(d) => {
                setDate(toYmd(d));
              }}
            />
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
              if (!photos.includes(key) || isLocalPdf(key)) return;
              haptic("tap");
              try {
                const turned = await rotateLocal(key);
                setPhotos((list) => list.map((u) => (u === key ? turned : u)));
              } catch {}
            }}
            onCropLocal={
              !canCrop
                ? undefined
                : async (key) => {
                    if (!photos.includes(key) || isLocalPdf(key)) return;
                    Keyboard.dismiss();
                    const cropped = await cropLocalPhoto(key);
                    if (!cropped) return;
                    forgetReceiptImage(key);
                    setPhotos((list) =>
                      list.map((u) => (u === key ? cropped : u)),
                    );
                  }
            }
            onCropSaved={
              editId && canCrop
                ? (a) => void cropSavedPhoto(editId, a)
                : undefined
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
          onFocus={() => {
            noteFocused.current = true;
            setTimeout(
              () => scroll.current?.scrollToEnd({ animated: true }),
              300,
            );
          }}
          onBlur={() => {
            noteFocused.current = false;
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
        pointerEvents={ANDROID && !kbUp ? "none" : "auto"}
        style={[
          styles.accessory,
          { backgroundColor: c.card, borderTopColor: c.border },
          barStyle,
          ANDROID ? (kbUp ? { bottom: hidden } : { opacity: 0 }) : null,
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
  restored: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  restoredText: { flex: 1, fontSize: 14 },
  restoredBtn: { fontSize: 14, fontWeight: "600" },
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
