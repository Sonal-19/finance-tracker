import { DatePicker, Host, Toggle } from "@expo/ui/swift-ui";
import {
  datePickerStyle,
  labelsHidden,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import type { ReactNode } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from "react-native";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

/**
 * Settings-style rows for an inset-grouped `Card` (iOS Settings look):
 * label on the left, the control on the right, hairlines between rows.
 */

export const toYmd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const fromYmd = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1, 12);
};

function Row(props: { first?: boolean; children: ReactNode; tall?: boolean }) {
  const c = useColors();
  return (
    <View
      style={[
        styles.row,
        props.tall && styles.tall,
        !props.first && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: c.border,
        },
      ]}
    >
      {props.children}
    </View>
  );
}

/** The system switch (SwiftUI Toggle): React Native's Switch draws off
 * centre on current iOS, above the row's label. */
export function NativeSwitch(props: {
  value: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Host matchContents>
      <Toggle
        isOn={props.value}
        onIsOnChange={(v) => {
          if (props.disabled) return;
          haptic("select");
          props.onChange(v);
        }}
        modifiers={[labelsHidden(), tint(c.primary)]}
      />
    </Host>
  );
}

/** Label on the left, a right-aligned text field. */
export function TextRow(
  props: TextInputProps & { label: string; first?: boolean; invalid?: boolean },
) {
  const c = useColors();
  const { label, first, invalid, style, ...rest } = props;
  return (
    <Row first={first}>
      <Text style={[styles.label, { color: c.foreground }]}>{label}</Text>
      <TextInput
        placeholderTextColor={c.muted}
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
        <Host matchContents>
          <DatePicker
            selection={fromYmd(props.value)}
            range={{
              ...(props.min ? { start: fromYmd(props.min) } : {}),
              ...(props.max ? { end: fromYmd(props.max) } : {}),
            }}
            displayedComponents={["date"]}
            onDateChange={(d) => {
              haptic("select");
              props.onChange(toYmd(d));
            }}
            modifiers={[datePickerStyle("compact")]}
          />
        </Host>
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
