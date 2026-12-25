import type { SplitMethod } from "$/lib/utils/split-shares";
import { type ReactNode, useState } from "react";
import { FlatList, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NativeButton } from "@/components/native/button";
import { RowDivider } from "@/components/row-divider";
import { SymbolView } from "@/components/symbol";
import { SectionLabel } from "@/components/ui";
import { CURRENCY_SYMBOL } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { ANDROID } from "@/lib/platform";
import { useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

import { styles } from "./split-choices.styles";

export const ME = "me";

export const METHODS: { value: SplitMethod; label: string }[] = [
  { value: "equal", label: "Equally" },
  { value: "exact", label: CURRENCY_SYMBOL },
  { value: "percent", label: "%" },
  { value: "shares", label: "Shares" },
];

export function ChoiceRow(props: {
  left: ReactNode;
  title: string;
  subtitle?: string;
  on: boolean;
  mark: "check" | "circle";
  first?: boolean;
  accessory?: ReactNode;
  onPress: () => void;
}) {
  const c = useColors();
  const ripple = useRipple();
  return (
    <Pressable
      android_ripple={ripple}
      onPress={() => {
        haptic("select");
        props.onPress();
      }}
      accessibilityRole={props.mark === "check" ? "radio" : "checkbox"}
      accessibilityState={
        props.mark === "check" ? { selected: props.on } : { checked: props.on }
      }
      accessibilityLabel={props.title}
    >
      {({ pressed }) => (
        <View
          style={[
            styles.row,
            pressed && !ripple && { backgroundColor: c.surface },
          ]}
        >
          {props.first ? null : <RowDivider left={62} />}
          {props.left}
          <View style={{ flex: 1 }}>
            <Text
              style={{ color: c.foreground, fontSize: 17 }}
              numberOfLines={1}
            >
              {props.title}
            </Text>
            {props.subtitle ? (
              <Text style={{ color: c.muted, fontSize: 13 }}>
                {props.subtitle}
              </Text>
            ) : null}
          </View>
          {props.accessory}
          {props.mark === "check" ? (
            props.on ? (
              <SymbolView name="checkmark" size={17} tintColor={c.primary} />
            ) : null
          ) : (
            <SymbolView
              name={props.on ? "checkmark.circle.fill" : "circle"}
              size={22}
              tintColor={props.on ? c.primary : c.muted}
            />
          )}
        </View>
      )}
    </Pressable>
  );
}

export function ListSheet<T>(props: {
  title: string;
  placeholder: string;
  items: T[];
  match: (item: T, q: string) => boolean;
  keyOf: (item: T) => string;
  renderItem: (item: T, i: number) => ReactNode;
  header?: ReactNode;
  rest?: T[];
  restLabel?: string;
  empty?: (q: string) => ReactNode;
  onAdd?: () => void;
  addLabel?: string;
  top?: ReactNode;
  onClose: () => void;
}) {
  const c = useColors();
  const top = useSafeAreaInsets().top;
  const [q, setQ] = useState("");
  const s = q.trim().toLowerCase();
  const shown = s
    ? props.items.filter((x) => props.match(x, s))
    : (props.rest ?? props.items);
  const done = (
    <NativeButton
      label="Done"
      symbol="checkmark"
      iconOnly
      variant={ANDROID ? "plain" : "prominent"}
      style={ANDROID && { marginLeft: -12 }}
      onPress={props.onClose}
    />
  );
  const add = props.onAdd ? (
    <NativeButton
      label={props.addLabel ?? "Add"}
      symbol="person.badge.plus"
      iconOnly
      variant="glass"
      onPress={props.onAdd}
    />
  ) : null;

  return (
    <View style={[styles.sheet, { backgroundColor: c.background }]}>
      <View style={[styles.sheetHead, ANDROID && { paddingTop: top + 12 }]}>
        {ANDROID ? done : (add ?? <View style={styles.headSlot} />)}
        <Text
          style={[
            styles.sheetTitle,
            { color: c.foreground },
            ANDROID && { flex: 1, marginLeft: 16, textAlign: "left" },
          ]}
        >
          {props.title}
        </Text>
        {ANDROID ? add : done}
      </View>
      {props.top}
      <View style={[styles.search, { backgroundColor: c.surface }]}>
        <SymbolView name="magnifyingglass" size={16} tintColor={c.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={props.placeholder}
          placeholderTextColor={c.muted}
          style={[styles.searchInput, { color: c.foreground }]}
          autoCorrect={false}
          clearButtonMode="while-editing"
          returnKeyType="search"
        />
      </View>
      <FlatList
        data={shown}
        keyExtractor={props.keyOf}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          props.header && !s ? (
            <>
              <View style={[styles.card, { backgroundColor: c.card }]}>
                {props.header}
              </View>
              {props.restLabel ? (
                <View style={styles.restLabel}>
                  <SectionLabel>{props.restLabel}</SectionLabel>
                </View>
              ) : null}
            </>
          ) : undefined
        }
        renderItem={({ item, index }) => (
          <View
            style={[
              styles.cardMid,
              { backgroundColor: c.card },
              index === 0 && styles.cardTop,
              index === shown.length - 1 && styles.cardBottom,
            ]}
          >
            {props.renderItem(item, index)}
          </View>
        )}
        ListEmptyComponent={
          !s && props.rest?.length === 0 && props.items.length ? undefined : (
            <View style={{ alignItems: "center", gap: 14 }}>
              <Text style={[styles.none, { color: c.muted }]}>
                {s ? `Nothing matches “${q.trim()}”` : "Nothing here yet"}
              </Text>
              {s ? props.empty?.(q.trim()) : null}
            </View>
          )
        }
      />
    </View>
  );
}
