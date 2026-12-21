import type { ComponentRef, ReactNode, Ref } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from "react-native";

import { DateField } from "@/components/native/date-field";
import { NativeSwitch } from "@/components/native/switch";
import { useColors } from "@/lib/theme";
import { fromYmd, toYmd } from "@/lib/ymd";

/**
 * Settings-style rows for an inset-grouped `Card` (iOS Settings look):
 * label on the left, the control on the right, hairlines between rows.
 */

function Row(props: { first?: boolean; children: ReactNode; tall?: boolean }) {
  const c = useColors();
  return (
    <View
      style={[
        styles.row,
        props.tall && styles.tall,
        !props.first && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: c.separator,
        },
      ]}
    >
      {props.children}
    </View>
  );
}

/** Label on the left, a right-aligned text field. */
export function TextRow(
  props: TextInputProps & {
    label: string;
    first?: boolean;
    /** Red text and label (a bad value, or empty after a save was tried). */
    invalid?: boolean;
    ref?: Ref<ComponentRef<typeof TextInput>>;
  },
) {
  const c = useColors();
  const { label, first, invalid, style, ...rest } = props;
  return (
    <Row first={first}>
      <Text
        style={[
          styles.label,
          { color: invalid ? c.destructive : c.foreground },
        ]}
      >
        {label}
      </Text>
      <TextInput
        placeholderTextColor={invalid ? c.destructive : c.muted}
        clearButtonMode="while-editing"
        {...rest}
        style={[
          styles.input,
          { color: invalid ? c.destructive : c.foreground },
          style,
        ]}
      />
    </Row>
  );
}

/** A full-width text field with a small caption (longer text). */
export function AreaRow(
  props: TextInputProps & { label: string; first?: boolean },
) {
  const c = useColors();
  const { label, first, style, ...rest } = props;
  return (
    <Row first={first} tall>
      <View style={styles.area}>
        <Text style={[styles.caption, { color: c.muted }]}>{label}</Text>
        <TextInput
          placeholderTextColor={c.muted}
          multiline
          {...rest}
          style={[styles.areaInput, { color: c.foreground }, style]}
        />
      </View>
    </Row>
  );
}

export function SwitchRow(props: {
  label: string;
  detail?: string;
  value: boolean;
  onChange: (on: boolean) => void;
  first?: boolean;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Row first={props.first} tall={!!props.detail}>
      <View style={styles.flex}>
        <Text
          style={[
            styles.label,
            { color: props.disabled ? c.muted : c.foreground },
          ]}
        >
          {props.label}
        </Text>
        {props.detail ? (
          <Text style={[styles.detail, { color: c.muted }]}>
            {props.detail}
          </Text>
        ) : null}
      </View>
      <NativeSwitch
        value={props.value}
        disabled={props.disabled}
        onChange={props.onChange}
      />
    </Row>
  );
}

/** An optional date: a switch turns it on, then a compact picker. */
export function OptionalDateRow(props: {
  label: string;
  value: string;
  onChange: (ymd: string) => void;
  first?: boolean;
  min?: string;
  max?: string;
  /** Picked when it is switched on. */
  start?: string;
}) {
  const c = useColors();
  const on = !!props.value;
  return (
    <Row first={props.first}>
      <Text style={[styles.label, styles.flex, { color: c.foreground }]}>
        {props.label}
      </Text>
      {on ? (
        <DateField
          value={fromYmd(props.value)}
          min={props.min ? fromYmd(props.min) : undefined}
          max={props.max ? fromYmd(props.max) : undefined}
          onChange={(d) => {
            props.onChange(toYmd(d));
          }}
        />
      ) : null}
      <NativeSwitch
        value={on}
        onChange={(v) =>
          props.onChange(v ? (props.start ?? toYmd(new Date())) : "")
        }
      />
    </Row>
  );
}

/** Grey text under a card. */
export function Footnote({
  children,
  error,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  const c = useColors();
  return (
    <Text style={[styles.footnote, { color: error ? c.destructive : c.muted }]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    minHeight: 48,
  },
  tall: { paddingVertical: 10 },
  flex: { flex: 1 },
  label: { fontSize: 16 },
  detail: { fontSize: 13, marginTop: 2 },
  input: { flex: 1, fontSize: 16, textAlign: "right", paddingVertical: 12 },
  area: { flex: 1, gap: 4 },
  caption: { fontSize: 12, fontWeight: "600" },
  areaInput: { fontSize: 16, minHeight: 44, paddingVertical: 2 },
  footnote: { fontSize: 13, marginHorizontal: 16, marginTop: -4 },
});

export { NativeSwitch };
