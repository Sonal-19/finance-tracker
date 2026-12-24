import { useMemo, useState } from "react";
import { FlatList, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NativeButton } from "@/components/native/button";
import { SymbolView } from "@/components/symbol";
import { ANDROID } from "@/lib/platform";
import { pressedStyle, rippleClip, useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

import { styles } from "./category-grid.styles";
import { EntityIcon } from "./ui";

export type PickerCategory = {
  id: number;
  name: string;
  icon?: string | null;
  color?: string | null;
  txnCount?: number;
};

export function Chip(props: {
  label: string;
  color?: string | null;
  on: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  const ripple = useRipple();
  const fill = props.color ?? c.primary;
  return (
    <Pressable
      android_ripple={ripple}
      onPress={props.onPress}
      style={[
        rippleClip,
        styles.chip,
        {
          backgroundColor: props.on ? fill : c.card,
          borderColor: props.on ? fill : c.border,
        },
      ]}
      accessibilityRole="radio"
      accessibilityState={{ selected: props.on }}
    >
      {props.color && !props.on ? (
        <View style={[styles.dot, { backgroundColor: props.color }]} />
      ) : null}
      <Text
        style={[
          styles.chipText,
          {
            color: props.on
              ? props.color
                ? "#fff"
                : c.onPrimary
              : c.foreground,
          },
        ]}
        numberOfLines={1}
      >
        {props.label}
      </Text>
    </Pressable>
  );
}

export function Grid(props: {
  categories: PickerCategory[];
  value: number | null;
  autoLabel?: string;
  onPick: (id: number | null) => void;
  onCreate?: (name?: string) => void;
  onClose: () => void;
}) {
  const c = useColors();
  const ripple = useRipple();
  const top = useSafeAreaInsets().top;
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s
      ? props.categories.filter((x) => x.name.toLowerCase().includes(s))
      : props.categories;
  }, [q, props.categories]);

  return (
    <View style={[styles.sheet, { backgroundColor: c.background }]}>
      <View style={[styles.sheetHead, ANDROID && { paddingTop: top + 12 }]}>
        {ANDROID ? (
          <NativeButton
            label="Close"
            symbol="xmark"
            iconOnly
            variant="plain"
            color={c.foreground}
            onPress={props.onClose}
          />
        ) : null}
        <Text
          style={[
            styles.sheetTitle,
            { color: c.foreground },
            ANDROID && { flex: 1, marginLeft: 16 },
          ]}
        >
          Category
        </Text>
        {ANDROID ? null : (
          <NativeButton
            label="Done"
            symbol="checkmark"
            iconOnly
            onPress={props.onClose}
          />
        )}
      </View>
      <View style={[styles.search, { backgroundColor: c.surface }]}>
        <SymbolView name="magnifyingglass" size={16} tintColor={c.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search categories"
          placeholderTextColor={c.muted}
          style={[styles.searchInput, { color: c.foreground }]}
          autoCorrect={false}
          clearButtonMode="while-editing"
          returnKeyType="search"
        />
      </View>
      <FlatList
        data={shown}
        keyExtractor={(x) => String(x.id)}
        numColumns={4}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={styles.grid}
        ListHeaderComponent={
          props.autoLabel && !q ? (
            <Pressable
              android_ripple={ripple}
              onPress={() => props.onPick(null)}
              style={[
                rippleClip,
                styles.autoRow,
                {
                  backgroundColor: props.value === null ? c.accent : c.card,
                },
              ]}
            >
              <SymbolView
                name="wand.and.stars"
                size={18}
                tintColor={c.primary}
              />
              <Text style={{ color: c.foreground, fontSize: 16, flex: 1 }}>
                {props.autoLabel}
              </Text>
              {props.value === null ? (
                <SymbolView name="checkmark" size={16} tintColor={c.primary} />
              ) : null}
            </Pressable>
          ) : undefined
        }
        ListEmptyComponent={
          <View style={{ alignItems: "center", gap: 14 }}>
            <Text style={[styles.none, { color: c.muted }]}>
              No category matches “{q.trim()}”
            </Text>
            {props.onCreate ? (
              <Pressable
                android_ripple={ripple}
                onPress={() => props.onCreate?.(q.trim())}
                style={[
                  rippleClip,
                  styles.createBtn,
                  { backgroundColor: c.primary },
                ]}
                accessibilityRole="button"
              >
                <Text
                  style={{
                    color: c.onPrimary,
                    fontSize: 16,
                    fontWeight: "600",
                  }}
                >
                  Create “{q.trim()}”
                </Text>
              </Pressable>
            ) : null}
          </View>
        }
        ListFooterComponent={
          props.onCreate && shown.length ? (
            <Pressable
              onPress={() => props.onCreate?.(q.trim() || undefined)}
              android_ripple={ripple}
              style={({ pressed }) => [
                styles.autoRow,
                { backgroundColor: c.card },
                rippleClip,
                pressedStyle(pressed),
              ]}
              accessibilityRole="button"
            >
              <SymbolView
                name="plus.circle.fill"
                size={20}
                tintColor={c.primary}
              />
              <Text
                style={{ color: c.primary, fontSize: 16, fontWeight: "600" }}
              >
                New category
              </Text>
            </Pressable>
          ) : undefined
        }
        renderItem={({ item }) => {
          const on = item.id === props.value;
          return (
            <Pressable
              onPress={() => props.onPick(item.id)}
              android_ripple={ripple}
              style={({ pressed }) => [
                styles.cell,
                on && { backgroundColor: c.accent },
                rippleClip,
                pressedStyle(pressed),
              ]}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={item.name}
            >
              <EntityIcon icon={item.icon} color={item.color} size={44} />
              <Text
                style={[
                  styles.cellText,
                  { color: on ? c.accentText : c.foreground },
                  on && { fontWeight: "600" },
                ]}
                numberOfLines={2}
              >
                {item.name}
              </Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}
