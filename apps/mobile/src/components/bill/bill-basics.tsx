import { Text, TextInput, View } from "react-native";

import { CURRENCY_SYMBOL } from "@/lib/format";

import { styles } from "./bill-filing.styles";
import type { BillState } from "./use-bill";

export function BillAmount({
  c,
  amountRef,
  total,
  setTotal,
  tried,
  paise,
  editId,
  fromTxn,
  whatRef,
  description,
  setDescription,
}: Pick<
  BillState,
  | "c"
  | "amountRef"
  | "total"
  | "setTotal"
  | "tried"
  | "paise"
  | "editId"
  | "fromTxn"
  | "whatRef"
  | "description"
  | "setDescription"
>) {
  return (
    <>
      <View style={styles.amountRow}>
        <Text style={[styles.rupee, { color: c.foreground }]}>
          {CURRENCY_SYMBOL}
        </Text>
        <TextInput
          ref={amountRef}
          value={total}
          onChangeText={(v) => setTotal(v.replace(/[^0-9.]/g, ""))}
          placeholder="0"
          placeholderTextColor={tried && paise <= 0 ? c.expense : c.muted}
          keyboardType="decimal-pad"
          autoFocus={!editId && !fromTxn}
          style={[styles.amount, { color: c.foreground }]}
          accessibilityLabel="Amount"
        />
      </View>
      <View style={{ gap: 6 }}>
        <TextInput
          ref={whatRef}
          value={description}
          onChangeText={setDescription}
          placeholder="What was it for?"
          placeholderTextColor={c.muted}
          maxLength={120}
          returnKeyType="done"
          style={[
            styles.what,
            {
              color: c.foreground,
              backgroundColor: c.card,
              borderColor:
                tried && !description.trim() ? c.expense : "transparent",
            },
          ]}
          accessibilityLabel="What for"
          accessibilityHint={
            tried && !description.trim() ? "Needed to save the bill" : undefined
          }
        />
        {tried && !description.trim() ? (
          <Text style={[styles.need, { color: c.expense }]}>
            Add what it was for
          </Text>
        ) : null}
      </View>
    </>
  );
}
