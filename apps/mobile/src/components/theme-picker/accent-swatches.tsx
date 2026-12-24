import { THEME_PRESETS } from "$/lib/utils/theme-tokens";
import { Pressable, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import { materialYouAvailable } from "@/lib/material-you";
import { rippleClip } from "@/lib/press";
import { paletteFor } from "@/lib/theme";
import { saveTheme } from "@/lib/theme-sync";

import { styles } from "./accent-swatches.styles";
import type { ThemePickerState } from "./use-theme-picker";

export function AccentSwatches({
  ripple,
  wallpaper,
  setStore,
  c,
  preset,
  admin,
  user,
}: Pick<
  ThemePickerState,
  "ripple" | "wallpaper" | "setStore" | "c" | "preset" | "admin" | "user"
>) {
  return (
    <View style={styles.swatches}>
      {materialYouAvailable ? (
        <Pressable
          android_ripple={ripple}
          onPress={() => !wallpaper && setStore({ materialYou: true })}
          accessibilityRole="radio"
          accessibilityState={{ selected: wallpaper }}
          accessibilityLabel="Wallpaper colours (Material You)"
          hitSlop={4}
          style={[
            rippleClip,
            styles.ring,
            { borderColor: wallpaper ? c.primary : "transparent" },
          ]}
        >
          <View
            style={[
              styles.swatch,
              { backgroundColor: wallpaper ? c.primary : c.surface },
            ]}
          >
            <SymbolView
              name={{ ios: "wand.and.stars", android: "wallpaper" }}
              size={16}
              tintColor={wallpaper ? c.onPrimary : c.foreground}
            />
          </View>
        </Pressable>
      ) : null}
      {THEME_PRESETS.map((p) => {
        const on = !wallpaper && preset === p.id;
        const color = c.dark ? p.dark : p.light;
        return (
          <Pressable
            android_ripple={ripple}
            key={p.id}
            onPress={() => {
              if (on) return;
              setStore({ materialYou: false });
              if (preset !== p.id) void saveTheme({ colors: { PRESET: p.id } });
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${p.label} accent`}
            hitSlop={4}
            style={[
              rippleClip,
              styles.ring,
              { borderColor: on ? color : "transparent" },
            ]}
          >
            <View style={[styles.swatch, { backgroundColor: color }]}>
              {on ? (
                <SymbolView
                  name="checkmark"
                  size={14}
                  weight="bold"
                  tintColor={
                    paletteFor(c.mode, admin, {
                      ...user,
                      PRESET: p.id,
                    }).onPrimary
                  }
                />
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
