import { DatePicker, Host, Picker, Text as SText } from "@expo/ui/swift-ui";
import { datePickerStyle, pickerStyle, tag } from "@expo/ui/swift-ui/modifiers";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  useAnimatedKeyboard,
  useAnimatedStyle,
} from "react-native-reanimated";
import { fromAmount, toAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useBooks } from "@/lib/manage";
import {
  useAccounts,
  useCategories,
  useSaveTransaction,
  useTransaction,
} from "@/lib/queries";
import { useColors } from "@/lib/theme";

type Params = {
  type?: string;
  categoryId?: string;
  amount?: string;
  note?: string;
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
  const [accountId, setAccountId] = useState<number | null>(null);
  const [bookId, setBookId] = useState<number | null>(null);
  const [date, setDate] = useState(toYmd(new Date()));
  const [note, setNote] = useState(p.note ?? "");
  const prefilled = useRef(false);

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
    save.save({
      id: editId || undefined,
      // A string at runtime (Eden `parseDate: false`), typed as Date.
      updatedAt:
        editId && source.data ? String(source.data.updatedAt) : undefined,
      type,
      amount: paise,
      categoryId,
      accountId: accountId ?? undefined,
      bookId: bookId ?? undefined,
      date,
      note: note.trim() || null,
    });
    // Saved on the device; it goes to the server in the background.
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const tint = type === "credit" ? c.income : c.expense;
  const keyboard = useAnimatedKeyboard();
  const barStyle = useAnimatedStyle(() => ({
    opacity: keyboard.height.value > 0 ? 1 : 0,
    transform: [{ translateY: -keyboard.height.value }],
  }));

  return (
    <>
      {/* The ScrollView must be the sheet's first view for formSheet sizing. */}
      <ScrollView
        style={{ backgroundColor: c.background }}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <View style={styles.header}>
          <Pressable hitSlop={12} onPress={() => router.back()}>
            <Text style={[styles.headerBtn, { color: c.primary }]}>Cancel</Text>
          </Pressable>
          <Text style={[styles.headerTitle, { color: c.foreground }]}>
            {editId ? "Edit transaction" : "New transaction"}
          </Text>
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
          <Text style={[styles.rupee, { color: tint }]}>₹</Text>
          <TextInput
            value={amount}
            onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ""))}
            placeholder="0"
            placeholderTextColor={c.muted}
            keyboardType="decimal-pad"
            autoFocus={!sourceId}
            style={[styles.amount, { color: tint }]}
            accessibilityLabel="Amount in rupees"
          />
        </View>

        <Text style={[styles.label, { color: c.muted }]}>CATEGORY</Text>
        <View style={styles.chips}>
          {options.map((o) => {
            const on = o.id === categoryId;
            return (
              <Pressable
                key={o.id}
                onPress={() => {
                  haptic("select");
                  setCategoryId(o.id);
                }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: on ? (o.color ?? c.primary) : c.card,
                    borderColor: on ? "transparent" : c.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: on ? "#fff" : (o.color ?? c.muted) },
                  ]}
                />
                <Text
                  style={[
                    styles.chipText,
                    { color: on ? "#fff" : c.foreground },
                  ]}
                >
                  {o.name}
                </Text>
              </Pressable>
            );
          })}
          {cats.isPending ? <ActivityIndicator /> : null}
        </View>

        {active.length > 1 ? (
          <>
            <Text style={[styles.label, { color: c.muted }]}>
              PAYMENT METHOD
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.row}
            >
              {active.map((a, i) => {
                const on = accountId ? a.id === accountId : i === 0;
                return (
                  <Pressable
                    key={a.id}
                    onPress={() => {
                      haptic("select");
                      setAccountId(a.id);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: on ? c.primary : c.card,
                        borderColor: on ? "transparent" : c.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: on ? "#fff" : c.foreground },
                      ]}
                    >
                      {a.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        ) : null}

        {activeBooks.length > 1 ? (
          <>
            <Text style={[styles.label, { color: c.muted }]}>BOOK</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.row}
            >
              {activeBooks.map((b) => {
                const on = bookId ? b.id === bookId : !!b.defaultSince;
                return (
                  <Pressable
                    key={b.id}
                    onPress={() => {
                      haptic("select");
                      setBookId(b.id);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: on ? b.color : c.card,
                        borderColor: on ? "transparent" : c.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: on ? "#fff" : c.foreground },
                      ]}
                    >
                      {b.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        ) : null}

        <View style={[styles.card, { backgroundColor: c.card }]}>
          <Text style={[styles.cardLabel, { color: c.foreground }]}>Date</Text>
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

        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Note (optional)"
          placeholderTextColor={c.muted}
          maxLength={500}
          returnKeyType="done"
          onSubmitEditing={submit}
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
          <Text style={styles.saveText}>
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
          <Text style={styles.saveText}>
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
  headerBtn: { fontSize: 17 },
  bold: { fontWeight: "700" },
  body: { padding: 20, paddingTop: 22, gap: 14, paddingBottom: 60 },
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
  label: { fontSize: 13, fontWeight: "600", marginTop: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  row: { gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { fontSize: 15, fontWeight: "500" },
  card: {
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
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
