import { Pressable, StyleSheet, Text, View } from "react-native";
import { Segmented } from "@/components/native/segmented";
import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";
import {
  QR_STYLE_LABEL,
  type QrStyle,
  SHARE_FIELD_LABEL,
  SHARE_QR_STYLES,
  type ShareField,
  type ShareFormat,
  type SharePrefs,
  type ShareTemplate,
  sendsPhoto,
} from "$/lib/utils/share";

export const FORMAT_OPTIONS: { value: ShareFormat; label: string }[] = [
  { value: "photo", label: "Picture" },
  { value: "text", label: "Text" },
  { value: "both", label: "Both" },
];

export const TEMPLATE_OPTIONS: { value: ShareTemplate; label: string }[] = [
  { value: "theme", label: "Auto" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "amoled", label: "AMOLED" },
];

export const QR_STYLE_OPTIONS: { value: QrStyle; label: string }[] =
  SHARE_QR_STYLES.map((value) => ({ value, label: QR_STYLE_LABEL[value] }));

/**
 * The share screen's choices for this one share, starting from the saved
 * defaults: what to send, the picture's look, and the parts to include.
 * `fields` lists the parts this kind of share has (a balance has only the
 * amount). "Make default" saves the current choices to user config.
 */
export function ShareOptions(props: {
  value: SharePrefs;
  onChange: (patch: Partial<SharePrefs>) => void;
  fields: readonly ShareField[];
  /** The picture has a QR code, so its style can be picked. */
  hasQr?: boolean;
  /** Shown when the choices differ from the saved defaults. */
  onMakeDefault?: () => void;
}) {
  const c = useColors();
  const v = props.value;
  return (
    <View style={styles.wrap}>
      <Segmented
        style={styles.segment}
        value={v.FORMAT}
        options={FORMAT_OPTIONS}
        onChange={(FORMAT) => props.onChange({ FORMAT })}
      />
      {sendsPhoto(v.FORMAT) ? (
        <Segmented
          style={styles.segment}
          value={v.TEMPLATE}
          options={TEMPLATE_OPTIONS}
          onChange={(TEMPLATE) => props.onChange({ TEMPLATE })}
        />
      ) : null}
      {sendsPhoto(v.FORMAT) && props.hasQr ? (
        <Segmented
          style={styles.segment}
          value={v.QR}
          options={QR_STYLE_OPTIONS}
          onChange={(QR) => props.onChange({ QR })}
        />
      ) : null}
      <View style={styles.chips}>
        {props.fields.map((f) => {
          const on = v[f] === "shown";
          return (
            <Pressable
              key={f}
              onPress={() => {
                haptic("select");
                props.onChange({ [f]: on ? "hidden" : "shown" });
              }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              style={[
                styles.chip,
                {
                  backgroundColor: on ? c.accent : c.card,
                  borderColor: on ? c.primary : c.border,
                },
              ]}
            >
              <SymbolView
                name={on ? "checkmark" : "eye.slash"}
                size={13}
                tintColor={on ? c.accentText : c.muted}
              />
              <Text
                style={[
                  styles.chipText,
                  { color: on ? c.accentText : c.muted },
                ]}
              >
                {SHARE_FIELD_LABEL[f]}
              </Text>
            </Pressable>
          );
        })}
        {props.onMakeDefault ? (
          <Pressable
            onPress={props.onMakeDefault}
            hitSlop={8}
            accessibilityRole="button"
            style={styles.makeDefault}
          >
            <Text style={{ color: c.primary, fontSize: 14, fontWeight: "600" }}>
              Make default
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10, paddingHorizontal: 20 },
  segment: { width: "100%", height: 34 },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipText: { fontSize: 13, fontWeight: "600" },
  makeDefault: { marginLeft: "auto", paddingVertical: 6 },
});
