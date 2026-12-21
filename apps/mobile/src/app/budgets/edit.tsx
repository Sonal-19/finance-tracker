import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, Text } from "react-native";

import { CategoryPicker } from "@/components/category-picker";
import { SheetScrollView } from "@/components/sheet-scroll";
import { Card, Field, SectionLabel, SheetHeader, ui } from "@/components/ui";
import { CURRENCY_SYMBOL, fromAmount, toAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { useSaveBudget, useSaveOverallBudget } from "@/lib/manage";
import { useRipple } from "@/lib/press";
import { useBudget, useCategories } from "@/lib/queries";
import { useSaveGuard } from "@/lib/save-guard";
import { useColors } from "@/lib/theme";

/** Set the overall monthly budget (`?overall=1`) or one category's. */
export default function EditBudget() {
  const c = useColors();
  const iconRipple = useRipple({ borderless: true });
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
  const [filled, setFilled] = useState(false);

  // Filled once, during render (not in an effect), when the data is in.
  if (budgets && !filled) {
    setFilled(true);
    const current = overall
      ? budgets.overall.budget
      : budgets.categories.find((b) => b.category.id === categoryId)?.amount;
    if (current) setAmount(fromAmount(current));
  }

  const expense = cats.filter((x) => x.type === "debit");
  // A category that already has a budget starts from its amount.
  const pickCategory = (id: number | null) => {
    setCategoryId(id);
    const current = budgets?.categories.find((b) => b.category.id === id);
    if (current) setAmount(fromAmount(current.amount));
  };
  const paise = toAmount(amount);
  const saving = saveOne.isPending || saveOverall.isPending;
  const guard = useSaveGuard();
  const missing =
    paise <= 0
      ? guard.need("amount", "Add an amount")
      : !overall && !categoryId
        ? guard.need("category", "Pick a category", () => {})
        : null;

  const submit = () => {
    if (!guard.ok(missing)) return;
    const done = { onSuccess: () => router.back() };
    if (overall) saveOverall.mutate(paise, done);
    else if (categoryId) saveOne.mutate({ categoryId, amount: paise }, done);
  };

  return (
    <SheetScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={ui.sheet}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="interactive"
    >
      <SheetHeader
        title={overall ? "Monthly budget" : "Category budget"}
        saving={saving}
        onSave={submit}
      />
      <Card>
        <Field
          ref={guard.ref("amount")}
          error={guard.error("amount", missing)}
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
          android_ripple={iconRipple}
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
          {guard.error("category", missing) ? (
            <Text
              style={{ color: c.expense, fontSize: 13, marginHorizontal: 4 }}
            >
              {guard.error("category", missing)}
            </Text>
          ) : null}
          {/* The add sheet's picker: the choice, a line of the most used,
              the full searchable grid and "New category". */}
          <CategoryPicker
            categories={expense}
            value={categoryId}
            onChange={pickCategory}
            createType="debit"
          />
        </>
      ) : null}
    </SheetScrollView>
  );
}
