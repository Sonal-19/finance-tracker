import type { SFSymbol } from "expo-symbols";
import type { ReactNode } from "react";
import { Text, TextInput, type TextInputProps, View } from "react-native";

import { NativeButton } from "@/components/native/button";
import { useColors } from "@/lib/theme";

import { s } from "./link.styles";

export function Panel({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <View style={[s.panel, { backgroundColor: c.card, borderColor: c.border }]}>
      {children}
    </View>
  );
}

export function Button({
  title,
  onPress,
  disabled,
  outline,
  symbol,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  outline?: boolean;
  symbol?: SFSymbol;
}) {
  const c = useColors();
  return (
    <NativeButton
      wide
      label={title}
      symbol={symbol}
      variant={outline ? "glass" : "prominent"}
      color={outline ? c.foreground : undefined}
      disabled={disabled}
      onPress={onPress}
    />
  );
}

export function Input(
  props: TextInputProps & { label: string; hint?: string },
) {
  const c = useColors();
  const { label, hint, style, ...rest } = props;
  return (
    <View style={{ gap: 4 }}>
      <Text style={[s.label, { color: c.muted }]}>{label}</Text>
      <TextInput
        placeholderTextColor={c.muted}
        {...rest}
        style={[
          s.input,
          { backgroundColor: c.surface, color: c.foreground },
          style,
        ]}
      />
      {hint ? (
        <Text style={{ color: c.muted, fontSize: 12 }}>{hint}</Text>
      ) : null}
    </View>
  );
}

export const cleanAmount = (v: string, prev: string) => {
  const t = v.replace(/[^\d.]/g, "");
  return /^\d{0,8}(\.\d{0,2})?$/.test(t) ? t : prev;
};
