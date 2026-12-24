import { type ComponentRef, type ReactNode, type Ref, useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from "react-native";

import { FaceView } from "@/components/avatar";
import { SelectMenu } from "@/components/native/select-menu";
import { type Face, faceLook } from "@/lib/avatar";
import { meterLook } from "@/lib/meter";
import { useColors } from "@/lib/theme";

import { styles } from "./look-pickers.styles";

export { EntityIcon } from "@/components/entity-icon";

export { ListRow, RowCard } from "@/components/native/rows";

export function Avatar(props: {
  name: string;
  linked?: boolean;
  size?: number;
  face?: Face | null;
  userId?: number | null;
}) {
  const c = useColors();
  return (
    <FaceView
      look={faceLook(props.face, props.userId, props.name)}
      size={props.size ?? 36}
      initialsBg={props.linked ? c.primary : c.surface}
      initialsColor={props.linked ? c.onPrimary : c.foreground}
    />
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text style={[styles.section, { color: c.muted }]}>{children}</Text>;
}

export function Card({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.card }]}>{children}</View>
  );
}

export function Field(
  props: TextInputProps & {
    label: string;
    ref?: Ref<ComponentRef<typeof TextInput>>;
    error?: string | null;
  },
) {
  const c = useColors();
  const { label, style, error, ...rest } = props;
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: error ? c.expense : c.muted }]}>
        {label}
      </Text>
      <TextInput
        placeholderTextColor={c.muted}
        accessibilityHint={error ?? undefined}
        {...rest}
        style={[styles.fieldInput, { color: c.foreground }, style]}
      />
      {error ? (
        <Text style={[styles.fieldError, { color: c.expense }]}>{error}</Text>
      ) : null}
    </View>
  );
}

export function MenuRow(props: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  create?: { label: string; onPress: () => void };
}) {
  const c = useColors();
  const [nonce, setNonce] = useState(0);
  const options = props.create
    ? [...props.options, { value: NEW, label: `+ ${props.create.label}` }]
    : props.options;
  return (
    <View style={styles.menuRow}>
      <Text style={{ color: c.foreground, fontSize: 16 }}>{props.label}</Text>
      <SelectMenu
        key={nonce}
        value={props.value}
        options={options}
        onChange={(v) => {
          if (v !== NEW) return props.onChange(v);
          setNonce((n) => n + 1);
          props.create?.onPress();
        }}
      />
    </View>
  );
}

const NEW = "__new__";

export function Empty({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text style={[styles.empty, { color: c.muted }]}>{children}</Text>;
}

export function Meter({ value, max }: { value: number; max: number }) {
  const c = useColors();
  const { ratio, color } = meterLook(value, max, c);
  return (
    <View style={[styles.meter, { backgroundColor: c.surface }]}>
      <View
        style={{
          width: `${Math.min(100, ratio * 100)}%`,
          height: "100%",
          borderRadius: 3,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

export const ui = StyleSheet.create({
  screen: { padding: 16, gap: 10, paddingBottom: 60 },
  sheet: { padding: 20, paddingTop: 22, gap: 12, paddingBottom: 60 },
});
