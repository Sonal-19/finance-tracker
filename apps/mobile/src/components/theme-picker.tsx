import { MODE_LABEL } from "$/lib/utils/theme-tokens";
import { Pressable, Text, View } from "react-native";

import { rippleClip } from "@/lib/press";
import { saveTheme } from "@/lib/theme-sync";

import { AccentSwatches } from "./theme-picker/accent-swatches";
import { styles } from "./theme-picker/accent-swatches.styles";
import { ModeTiles } from "./theme-picker/mode-tiles";
import { useThemePicker } from "./theme-picker/use-theme-picker";

const PHONE = process.env.EXPO_OS === "android" ? "phone" : "iPhone";

export function ThemePicker() {
  const state = useThemePicker();
  const { c, iconRipple, ripple, guest, mode, systemDark, wallpaper, custom } =
    state;

  return (
    <View style={styles.wrap}>
      <ModeTiles {...state} />

      {mode === "system" ? (
        <View style={[styles.line, { borderTopColor: c.border }]}>
          <Text style={[styles.lineLabel, { color: c.foreground }]}>
            When {PHONE} is dark
          </Text>
          <View style={[styles.segment, { backgroundColor: c.surface }]}>
            {(["dark", "amoled"] as const).map((d) => {
              const on = systemDark === d;
              return (
                <Pressable
                  android_ripple={ripple}
                  key={d}
                  onPress={() => !on && void saveTheme({ systemDark: d })}
                  style={[
                    rippleClip,
                    styles.segmentItem,
                    on && { backgroundColor: c.card },
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                >
                  <Text
                    style={{
                      color: on ? c.foreground : c.muted,
                      fontWeight: on ? "600" : "400",
                    }}
                  >
                    {MODE_LABEL[d]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      <View style={[styles.accentBox, { borderTopColor: c.border }]}>
        <Text style={[styles.lineLabel, { color: c.foreground }]}>Accent</Text>
        <AccentSwatches {...state} />
        {wallpaper ? (
          <Text style={[styles.note, { color: c.muted }]}>
            Colours follow your wallpaper (Material You) on this phone.
          </Text>
        ) : null}
        {custom ? (
          <View style={styles.customRow}>
            <Text style={[styles.note, { color: c.muted, flex: 1 }]}>
              Your own colours from spentowl.com are applied.
            </Text>
            <Pressable
              android_ripple={iconRipple}
              hitSlop={8}
              onPress={() =>
                void saveTheme({ colors: { LIGHT: {}, DARK: {}, AMOLED: {} } })
              }
            >
              <Text style={{ color: c.primary, fontWeight: "600" }}>Reset</Text>
            </Pressable>
          </View>
        ) : null}
        <Text style={[styles.note, { color: c.muted }]}>
          {guest
            ? `Saved on this ${PHONE}.`
            : "Synced with your account, so the web app matches."}
        </Text>
      </View>
    </View>
  );
}
