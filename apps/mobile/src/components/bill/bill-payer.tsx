import { Keyboard, Pressable, Text, View } from "react-native";

import { ME } from "@/components/bill/split-choices";
import { SymbolView } from "@/components/symbol";
import { Card, MenuRow } from "@/components/ui";
import { haptic } from "@/lib/haptics";
import { pressedStyle, rippleClip } from "@/lib/press";

import { styles } from "./bill-filing.styles";
import type { BillState } from "./use-bill";

export function BillPayer({
  payer,
  choices,
  setPayer,
  setWho,
  c,
  ripple,
  setSplitOpen,
  methodLabel,
  whoText,
  others,
}: Pick<
  BillState,
  | "payer"
  | "choices"
  | "setPayer"
  | "setWho"
  | "c"
  | "ripple"
  | "setSplitOpen"
  | "methodLabel"
  | "whoText"
  | "others"
>) {
  return (
    <Card>
      <MenuRow
        label="Paid by"
        value={payer}
        options={[
          { value: ME, label: "You" },
          ...choices.map((x) => ({ value: String(x.id), label: x.name })),
        ]}
        onChange={(k) => {
          setPayer(k);
          if (k !== ME)
            setWho((w) => [
              ...new Set([...w, ...(w.includes(ME) ? [] : [ME]), k]),
            ]);
        }}
      />
      <View style={[styles.line, { backgroundColor: c.border }]} />
      <Pressable
        android_ripple={ripple}
        onPress={() => {
          haptic("tap");
          Keyboard.dismiss();
          setSplitOpen(true);
        }}
        style={({ pressed }) => [
          styles.splitRow,
          rippleClip,
          pressedStyle(pressed, 0.6),
        ]}
        accessibilityRole="button"
        accessibilityLabel={`Split ${methodLabel} between ${whoText}. Change`}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: c.foreground, fontSize: 16 }}>
            Split {methodLabel.toLowerCase()}
          </Text>
          <Text
            style={{
              color: others.length ? c.muted : c.primary,
              fontSize: 14,
            }}
            numberOfLines={1}
          >
            {others.length ? whoText : "Choose people"}
          </Text>
        </View>
        <SymbolView name="chevron.right" size={14} tintColor={c.muted} />
      </Pressable>
    </Card>
  );
}
