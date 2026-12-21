import {
  MODE_LABEL,
  THEME_PRESETS,
  type ThemeChoice,
  type ThemeMode,
} from "$/lib/utils/theme";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import { materialYouAvailable } from "@/lib/material-you";
import { rippleClip, useRipple } from "@/lib/press";
import { useIsGuest } from "@/lib/session";
import {
  type Palette,
  paletteFor,
  useColors,
  usePresetId,
  useThemeStore,
} from "@/lib/theme";
import { saveTheme } from "@/lib/theme-sync";

const PHONE = process.env.EXPO_OS === "android" ? "phone" : "iPhone";

/** A tiny screen drawn in a mode's own colours. */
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

/** Settings → Appearance: mode, the dark style iOS switches to, accent. */
export function ThemePicker() {
  const c = useColors();
  const iconRipple = useRipple({ borderless: true });
  const ripple = useRipple();
  const guest = useIsGuest();
  const mode = useThemeStore((s) => s.mode);
  const systemDark = useThemeStore((s) => s.systemDark);
  const admin = useThemeStore((s) => s.admin);
  const user = useThemeStore((s) => s.user);
  const preset = usePresetId();
  const wallpaper = useThemeStore((s) => s.materialYou) && materialYouAvailable;
  const setStore = useThemeStore((s) => s.set);
  const custom = [user.LIGHT, user.DARK, user.AMOLED].some(
    (m) => Object.keys(m ?? {}).length > 0,
  );

  const previewOf = (m: ThemeMode) => paletteFor(m, admin, user);

  return (
    <View style={styles.wrap}>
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

      {mode === "system" ? (
        <View style={[styles.line, { borderTopColor: c.separator }]}>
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

      <View style={[styles.accentBox, { borderTopColor: c.separator }]}>
        <Text style={[styles.lineLabel, { color: c.foreground }]}>Accent</Text>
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
                  if (preset !== p.id)
                    void saveTheme({ colors: { PRESET: p.id } });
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

const styles = StyleSheet.create({
  wrap: { paddingVertical: 14 },
  tiles: { flexDirection: "row", gap: 10, paddingHorizontal: 14 },
  // Rounded like the preview frame, so the Android ripple has its shape.
  tile: { flex: 1, alignItems: "center", gap: 6, borderRadius: 12 },
  frame: {
    width: "100%",
    aspectRatio: 0.62,
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
  },
  frameOn: { borderWidth: 2.5 },
  split: { flex: 1, flexDirection: "row" },
  half: { flex: 1, overflow: "hidden" },
  preview: { flex: 1, padding: 5, gap: 4 },
  previewHero: { height: "26%", borderRadius: 4 },
  previewCard: { borderRadius: 4, padding: 4, gap: 3 },
  previewLine: { height: 3, borderRadius: 2, width: "75%", opacity: 0.85 },
  previewDot: {
    position: "absolute",
    right: 6,
    bottom: 6,
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  tileLabel: { fontSize: 13 },
  bold: { fontWeight: "600" },
  line: {
    marginTop: 14,
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  lineLabel: { fontSize: 16 },
  segment: { flexDirection: "row", borderRadius: 9, padding: 2 },
  segmentItem: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 7 },
  accentBox: {
    marginTop: 14,
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  swatches: { flexDirection: "row", justifyContent: "space-between" },
  ring: { borderWidth: 2, borderRadius: 18, padding: 2 },
  swatch: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  customRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  note: { fontSize: 13 },
});
