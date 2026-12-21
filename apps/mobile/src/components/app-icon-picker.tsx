import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

import { FtAppIcon } from "../../modules/ft-native";

/** Same ids as `brand/build.ts` (assets/icons/variants.json). Classic is the main icon; the rest
 * are the alternate icon sets `plugins/with-alternate-icons.js` adds as `AppIcon-<id>`. */
const ICONS = [
  {
    id: "classic",
    label: "Classic",
    thumb: require("../../assets/icons/classic-thumb.png"),
  },
  {
    id: "midnight",
    label: "Midnight",
    thumb: require("../../assets/icons/midnight-thumb.png"),
  },
  {
    id: "daylight",
    label: "Daylight",
    thumb: require("../../assets/icons/daylight-thumb.png"),
  },
  {
    id: "sunset",
    label: "Sunset",
    thumb: require("../../assets/icons/sunset-thumb.png"),
  },
  {
    id: "gold",
    label: "Gold",
    thumb: require("../../assets/icons/gold-thumb.png"),
  },
  {
    id: "night",
    label: "Night owl",
    thumb: require("../../assets/icons/night-thumb.png"),
  },
  {
    id: "liquid",
    label: "Liquid",
    thumb: require("../../assets/icons/liquid-thumb.png"),
  },
  {
    id: "line",
    label: "Outline",
    thumb: require("../../assets/icons/line-thumb.png"),
  },
] as const;

const nativeName = (id: string) => (id === "classic" ? null : `AppIcon-${id}`);
const idOf = (name: string | null) =>
  name?.replace(/^AppIcon-/, "") ?? "classic";

/** Grid of the Home Screen icons; null where the build can't switch icons. */
export function AppIconPicker() {
  const c = useColors();
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    FtAppIcon?.appIcon()
      .then((name) => setCurrent(idOf(name)))
      .catch(() => setCurrent("classic"));
  }, []);

  if (!FtAppIcon?.setAppIcon) return null;

  const pick = async (id: string) => {
    if (id === current) return;
    const before = current;
    setCurrent(id);
    haptic("select");
    try {
      await FtAppIcon?.setAppIcon?.(nativeName(id));
    } catch (e) {
      setCurrent(before);
      haptic("error");
      Alert.alert(
        "Couldn't change the icon",
        e instanceof Error ? e.message : undefined,
      );
    }
  };

  return (
    <View style={styles.grid}>
      {ICONS.map((icon) => {
        const on = icon.id === current;
        return (
          <Pressable
            key={icon.id}
            onPress={() => void pick(icon.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${icon.label} icon`}
            style={({ pressed }) => [styles.cell, pressed && { opacity: 0.6 }]}
          >
            <View
              style={[
                styles.ring,
                { borderColor: on ? c.primary : "transparent" },
              ]}
            >
              <Image source={icon.thumb} style={styles.icon} />
              {on ? (
                <View
                  style={[
                    styles.check,
                    { backgroundColor: c.primary, borderColor: c.card },
                  ]}
                >
                  <SymbolView
                    name="checkmark"
                    size={11}
                    weight="bold"
                    tintColor="#ffffff"
                  />
                </View>
              ) : null}
            </View>
            <Text
              style={[styles.label, { color: on ? c.foreground : c.muted }]}
              numberOfLines={1}
            >
              {icon.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const SIZE = 60;
const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 14,
    padding: 16,
  },
  cell: { width: "23%", alignItems: "center", gap: 6 },
  ring: {
    borderWidth: 2.5,
    borderRadius: SIZE * 0.25,
    borderCurve: "continuous",
    padding: 2,
  },
  icon: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE * 0.225,
    borderCurve: "continuous",
  },
  check: {
    position: "absolute",
    right: -6,
    bottom: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { fontSize: 12 },
});
