import { useMemo, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NativeButton } from "@/components/native/button";
import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { useCreateAndPick } from "@/lib/pick-return";
import { ANDROID } from "@/lib/platform";
import { pressedStyle, rippleClip, useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

import { EntityIcon } from "./ui";

export type PickerCategory = {
  id: number;
  name: string;
  icon?: string | null;
  color?: string | null;
  txnCount?: number;
};

/** How many of the most-used categories get a one-tap chip. */
const QUICK = 6;

/**
 * Category choice that stays one row tall however many categories there
 * are: the chosen one (tap to open the full, searchable grid) and a single
 * scrolling line of the most-used ones. `autoLabel` adds a "no category"
 * option (the bill's "Auto"), chosen when `value` is null.
 */
export function CategoryPicker(props: {
  categories: PickerCategory[];
  value: number | null;
  onChange: (id: number | null) => void;
  autoLabel?: string;
  /** Offer "New category" of this type; the new one is picked on save. */
  createType?: "debit" | "credit";
}) {
  const c = useColors();
  const ripple = useRipple();
  const [open, setOpen] = useState(false);
  const openCreate = useCreateAndPick("category", (id) => {
    haptic("success");
    props.onChange(id);
  });
  const create = props.createType
    ? (name?: string) => {
        haptic("tap");
        const go = () =>
          openCreate({
            type: props.createType!,
            ...(name ? { name } : {}),
          });
        if (!open) return go();
        // A sheet can't open over the closing modal: wait for it.
        setOpen(false);
        setTimeout(go, 350);
      }
    : undefined;
  const sorted = useMemo(
    () =>
      [...props.categories].sort(
        (a, b) => (b.txnCount ?? 0) - (a.txnCount ?? 0),
      ),
    [props.categories],
  );
  const selected = sorted.find((x) => x.id === props.value);
  const quick = sorted.slice(0, QUICK);
  // The chosen one is always first in the quick line, even if rarely used.
  if (selected && !quick.includes(selected)) quick.unshift(selected);

  const pick = (id: number | null) => {
    haptic("select");
    props.onChange(id);
    setOpen(false);
  };

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => {
          haptic("tap");
          setOpen(true);
        }}
        android_ripple={ripple}
        style={({ pressed }) => [
          styles.field,
          { backgroundColor: c.card },
          rippleClip,
          pressedStyle(pressed, 0.7),
        ]}
        accessibilityRole="button"
        accessibilityLabel={`Category: ${selected?.name ?? props.autoLabel ?? "none"}. Choose`}
      >
        {selected ? (
          <EntityIcon icon={selected.icon} color={selected.color} size={34} />
        ) : (
          <View style={[styles.emptyIcon, { borderColor: c.border }]}>
            <SymbolView name="tag" size={16} tintColor={c.muted} />
          </View>
        )}
        <Text
          style={[
            styles.fieldText,
            { color: selected || props.autoLabel ? c.foreground : c.muted },
          ]}
          numberOfLines={1}
        >
          {selected?.name ?? props.autoLabel ?? "Choose a category"}
        </Text>
        <Text style={{ color: c.muted, fontSize: 14 }}>
          {props.categories.length} ›
        </Text>
      </Pressable>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.quick}
        keyboardShouldPersistTaps="handled"
      >
        {props.autoLabel ? (
          <Chip
            label={props.autoLabel}
            on={props.value === null}
            onPress={() => pick(null)}
          />
        ) : null}
        {quick.map((x) => (
          <Chip
            key={x.id}
            label={x.name}
            color={x.color}
            on={x.id === props.value}
            onPress={() => pick(x.id)}
          />
        ))}
        {create ? (
          <Chip label="+ New" on={false} onPress={() => create()} />
        ) : null}
      </ScrollView>

      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setOpen(false)}
      >
        <Grid
          categories={sorted}
          value={props.value}
          autoLabel={props.autoLabel}
          onPick={pick}
          onCreate={create}
          onClose={() => setOpen(false)}
        />
      </Modal>
    </View>
  );
}

function Chip(props: {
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
          // Category colours are picked to carry white text (as on the web).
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

/** Every category as an icon grid with search, in a page sheet. */
function Grid(props: {
  categories: PickerCategory[];
  value: number | null;
  autoLabel?: string;
  onPick: (id: number | null) => void;
  onCreate?: (name?: string) => void;
  onClose: () => void;
}) {
  const c = useColors();
  const ripple = useRipple();
  // Android shows the modal full screen, edge to edge: clear the status bar.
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
          // Material: ✕ on the leading edge, like the form sheets.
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

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  emptyIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  fieldText: { flex: 1, fontSize: 17, fontWeight: "500" },
  quick: { gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 180,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  chipText: { fontSize: 14, fontWeight: "500" },
  sheet: { flex: 1 },
  sheetHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
  },
  sheetTitle: { fontSize: 20, fontWeight: "700" },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: 10 },
  grid: { padding: 10, paddingBottom: 40 },
  autoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    margin: 6,
    padding: 14,
    borderRadius: 14,
  },
  cell: {
    width: "25%",
    alignItems: "center",
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderRadius: 14,
  },
  cellText: { fontSize: 12, textAlign: "center" },
  none: { textAlign: "center", marginTop: 40, fontSize: 15 },
  createBtn: { borderRadius: 999, paddingHorizontal: 20, paddingVertical: 12 },
});
