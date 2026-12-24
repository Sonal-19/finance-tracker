import type { ThemeChoice } from "$/lib/utils/theme-tokens";
import { Pressable, Text, View } from "react-native";

import { rippleClip } from "@/lib/press";
import type { Palette } from "@/lib/theme";
import { saveTheme } from "@/lib/theme-sync";

import { styles } from "./accent-swatches.styles";
import type { ThemePickerState } from "./use-theme-picker";

function Preview({ p }: { p: Palette }) {
  return (
    <View style={[styles.preview, { backgroundColor: p.background }]}>
      <View style={[styles.previewHero, { backgroundColor: p.hero }]} />
      <View style={[styles.previewCard, { backgroundColor: p.card }]}>
        <View style={[styles.previewLine, { backgroundColor: p.foreground }]} />
        <View
          style={[
            styles.previewLine,
            { backgroundColor: p.expense, width: "45%" },
          ]}
        />
      </View>
      <View style={[styles.previewDot, { backgroundColor: p.primary }]} />
    </View>
  );
}

const CHOICES: { id: ThemeChoice; label: string }[] = [
  { id: "system", label: "System" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "amoled", label: "AMOLED" },
];

export function ModeTiles({
  mode,
  ripple,
  c,
  previewOf,
  systemDark,
}: Pick<
  ThemePickerState,
  "mode" | "ripple" | "c" | "previewOf" | "systemDark"
>) {
  return (
    <View style={styles.tiles}>
      {CHOICES.map((o) => {
        const on = mode === o.id;
        return (
          <Pressable
            android_ripple={ripple}
            key={o.id}
            onPress={() => !on && void saveTheme({ mode: o.id })}
            style={[styles.tile, rippleClip]}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${o.label} appearance`}
          >
            <View
              style={[
                styles.frame,
                { borderColor: on ? c.primary : c.border },
                on && styles.frameOn,
              ]}
            >
              {o.id === "system" ? (
                <View style={styles.split}>
                  <View style={styles.half}>
                    <Preview p={previewOf("light")} />
                  </View>
                  <View style={styles.half}>
                    <Preview p={previewOf(systemDark)} />
                  </View>
                </View>
              ) : (
                <Preview p={previewOf(o.id)} />
              )}
            </View>
            <Text
              style={[
                styles.tileLabel,
                { color: on ? c.primary : c.foreground },
                on && styles.bold,
              ]}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
