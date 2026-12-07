import type { ComponentRef, RefObject } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { CategoryPicker } from "@/components/category-picker";
import { DateField } from "@/components/native/date-field";
import { SymbolView } from "@/components/symbol";
import { MenuRow } from "@/components/ui";
import {
  CURRENCY_SYMBOL,
  formatAmount,
  fromAmount,
  toAmount,
} from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useCreateAndPick } from "@/lib/pick-return";
import { useAccounts, useCategories } from "@/lib/queries";
import { type FieldKey, useScanStore } from "@/lib/scan-store";
import { useIsGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";
import { fromYmd, toYmd } from "@/lib/ymd";
import { onColor } from "$/lib/utils/theme";
import { Landing } from "./fx";

export type FieldTargets = RefObject<
  Record<FieldKey, ComponentRef<typeof View> | null>
>;

/** The form the values fly into: amount, note, category, method, date. */
export function ReviewCard(props: {
  targets: FieldTargets;
  tint: string;
  reduce: boolean;
  onSave: () => void;
  onEdit: () => void;
}) {
  const c = useColors();
  const guest = useIsGuest();
  const s = useScanStore();
  const newAccount = useCreateAndPick("account", (accountId) =>
    s.set({ accountId }),
  );
  const cats = useCategories();
  const accounts = useAccounts();
  const { tint, reduce, targets } = props;
  if (!s.scan) return null;
  const scan = s.scan;
  const type = scan.fields.type;
  const categories = (cats.data ?? []).filter((x) => x.type === type);
  const active = (accounts.data?.accounts ?? []).filter(
    (a) => a.status === "active",
  );
  const defaultAccount = active.find((a) => a.defaultSince) ?? active[0];
  const canSave = toAmount(s.amount) > 0 && !!s.categoryId;
  const target = (key: FieldKey) => (r: ComponentRef<typeof View> | null) => {
    targets.current[key] = r;
  };
  const guessed = s.ai?.category ?? scan.category;

  return (
    <ScrollView
      contentContainerStyle={styles.body}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <View style={styles.amountRow}>
        <Text style={[styles.rupee, { color: tint }]}>{CURRENCY_SYMBOL}</Text>
        <View ref={target("amount")} collapsable={false}>
          <Landing on={!!s.landed.amount} reduce={reduce}>
            <TextInput
              value={s.amount}
              onChangeText={(v) => s.set({ amount: v.replace(/[^0-9.]/g, "") })}
              placeholder="0"
              placeholderTextColor={c.muted}
              keyboardType="decimal-pad"
              style={[styles.amount, { color: tint }]}
              accessibilityLabel="Amount in rupees"
            />
          </Landing>
        </View>
      </View>

      {/* Laid out from the start (hidden until the total lands) so the
          fields below don't move after their flights are aimed. */}
      {scan.fields.candidates.length > 1 ? (
        <Landing on={!!s.landed.amount} reduce={reduce}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            {scan.fields.candidates.map((cand) => {
              const on = toAmount(s.amount) === cand.amount;
              return (
                <Pressable
                  key={cand.amount}
                  onPress={() => {
                    haptic("select");
                    s.set({ amount: fromAmount(cand.amount) });
                  }}
                  style={[styles.chip, { backgroundColor: on ? tint : c.card }]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: on ? onColor(tint) : c.foreground },
                    ]}
                  >
                    {cand.label ? `${cand.label} · ` : ""}
                    {formatAmount(cand.amount)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Landing>
      ) : null}

      <View ref={target("merchant")} collapsable={false}>
        <Landing on={!!s.landed.merchant} reduce={reduce}>
          <TextInput
            value={s.note}
            onChangeText={(note) => s.set({ note })}
            placeholder="Note (shop, what you bought)"
            placeholderTextColor={c.muted}
            maxLength={500}
            style={[
              styles.note,
              { backgroundColor: c.card, color: c.foreground },
            ]}
          />
        </Landing>
      </View>

      <CategoryPicker
        categories={categories}
        value={s.categoryId}
        onChange={(categoryId) => s.set({ categoryId })}
        createType="debit"
      />
      {scan.account && s.accountId === scan.account.id ? (
        <Reason icon="creditcard" text={scan.account.reason} />
      ) : null}
      {guessed ? (
        <Reason
          icon={s.ai?.category ? "sparkles" : "lightbulb"}
          text={guessed.reason}
        />
      ) : null}

      <View style={[styles.form, { backgroundColor: c.card }]}>
        {active.length > 1 ? (
          <>
            <MenuRow
              label="Paid with"
              value={String(s.accountId ?? defaultAccount?.id ?? "")}
              options={active.map((a) => ({
                value: String(a.id),
                label: a.name,
              }))}
              onChange={(v) => s.set({ accountId: Number(v) })}
              create={{
                label: "New payment method",
                onPress: () => newAccount(),
              }}
            />
            <View style={[styles.line, { backgroundColor: c.border }]} />
          </>
        ) : null}
        <View style={styles.formRow}>
          <Text style={[styles.label, { color: c.foreground }]}>Date</Text>
          <View ref={target("date")} collapsable={false}>
            <Landing on={!!s.landed.date} reduce={reduce}>
              <DateField
                value={fromYmd(s.date)}
                max={new Date()}
                onChange={(d) => {
                  s.set({ date: toYmd(d) });
                }}
              />
            </Landing>
          </View>
        </View>
      </View>

      {guest ? (
        <Text style={[styles.hint, { color: c.muted }]}>
          The photo isn't kept without an account.
        </Text>
      ) : null}

      <View style={styles.row}>
        <Pressable
          onPress={props.onEdit}
          style={({ pressed }) => [
            styles.secondary,
            { backgroundColor: c.card, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text style={[styles.btnText, { color: c.foreground }]}>
            Edit details
          </Text>
        </Pressable>
        <Pressable
          onPress={props.onSave}
          disabled={!canSave || s.phase === "saved"}
          style={({ pressed }) => [
            styles.primary,
            {
              backgroundColor: tint,
              opacity: !canSave ? 0.45 : pressed ? 0.85 : 1,
            },
          ]}
        >
          <Text style={[styles.btnText, { color: onColor(tint) }]}>
            {type === "credit" ? "Add income" : "Add expense"}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

/** Why a field was guessed ("Same as your last bill from …"). */
function Reason(props: {
  icon: "creditcard" | "sparkles" | "lightbulb";
  text: string;
}) {
  const c = useColors();
  return (
    <View style={styles.reason}>
      <SymbolView name={props.icon} size={12} tintColor={c.muted} />
      <Text style={[styles.reasonText, { color: c.muted }]}>{props.text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 20, gap: 12 },
  amountRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  rupee: { fontSize: 34, fontWeight: "600", marginRight: 4 },
  amount: {
    fontSize: 48,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    minWidth: 80,
    textAlign: "center",
  },
  chips: { gap: 8, paddingHorizontal: 2 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  chipText: { fontSize: 13, fontWeight: "600" },
  note: { borderRadius: 14, padding: 14, fontSize: 16 },
  reason: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: -4,
    paddingHorizontal: 4,
  },
  reasonText: { fontSize: 13 },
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
  label: { fontSize: 16 },
  hint: { fontSize: 13, textAlign: "center" },
  row: { flexDirection: "row", gap: 10, marginTop: 4 },
  secondary: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: "center",
  },
  primary: {
    flex: 1.4,
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: "center",
  },
  btnText: { fontSize: 17, fontWeight: "700" },
});
