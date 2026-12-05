import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  Card,
  EntityIcon,
  Field,
  SectionLabel,
  SheetHeader,
  ui,
} from "@/components/ui";
import { CURRENCY_SYMBOL, fromAmount, toAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useSaveBudget, useSaveOverallBudget } from "@/lib/manage";
import { useBudget, useCategories } from "@/lib/queries";
import { useColors } from "@/lib/theme";

/** Set the overall monthly budget (`?overall=1`) or one category's. */
export default function EditBudget() {
  const c = useColors();
  const p = useLocalSearchParams<{ overall?: string; categoryId?: string }>();
  const overall = p.overall === "1";
  const budgets = useBudget().data;
  const cats = useCategories().data ?? [];
  const saveOne = useSaveBudget();
  const saveOverall = useSaveOverallBudget();

  const [categoryId, setCategoryId] = useState<number | null>(
    Number(p.categoryId) || null,
  );
  const [amount, setAmount] = useState("");
  const filled = useRef(false);

  useEffect(() => {
    if (!budgets || filled.current) return;
    filled.current = true;
    const current = overall
      ? budgets.overall.budget
      : budgets.categories.find((b) => b.category.id === categoryId)?.amount;
    if (current) setAmount(fromAmount(current));
  }, [budgets, overall, categoryId]);

  const expense = cats.filter((x) => x.type === "debit");
  const paise = toAmount(amount);
  const saving = saveOne.isPending || saveOverall.isPending;
  const canSave = (overall || !!categoryId) && paise > 0;

  const submit = () => {
    if (!canSave) return;
    const done = { onSuccess: () => router.back() };
    if (overall) saveOverall.mutate(paise, done);
    else if (categoryId) saveOne.mutate({ categoryId, amount: paise }, done);
  };

  return (
    <ScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={ui.sheet}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="interactive"
    >
      <SheetHeader
        title={overall ? "Monthly budget" : "Category budget"}
        canSave={canSave}
        saving={saving}
        onSave={submit}
      />
      <Card>
        <Field
          label={`EVERY MONTH (${CURRENCY_SYMBOL})`}
          value={amount}
          onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ""))}
          placeholder="0"
          keyboardType="decimal-pad"
          autoFocus
        />
      </Card>
      {overall && budgets?.overall.budget !== null ? (
        <Pressable
          onPress={() => {
            haptic("warning");
            saveOverall.mutate(null, { onSuccess: () => router.back() });
          }}
          style={{ padding: 8 }}
        >
          <Text style={{ color: c.expense, fontSize: 16, textAlign: "center" }}>
            Remove monthly budget
          </Text>
        </Pressable>
      ) : null}
      {!overall ? (
        <>
          <SectionLabel>CATEGORY</SectionLabel>
          <View style={styles.chips}>
            {expense.map((cat) => {
              const on = cat.id === categoryId;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => {
                    haptic("select");
                    setCategoryId(cat.id);
                    const current = budgets?.categories.find(
                      (b) => b.category.id === cat.id,
                    );
                    if (current) setAmount(fromAmount(current.amount));
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: on ? cat.color : c.card,
                      borderColor: on ? "transparent" : c.border,
                    },
                  ]}
                >
                  {!on ? (
                    <EntityIcon icon={cat.icon} color={cat.color} size={20} />
                  ) : null}
                  <Text
                    style={{
                      color: on ? "#fff" : c.foreground,
                      fontSize: 15,
                      fontWeight: "500",
                    }}
                  >
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
