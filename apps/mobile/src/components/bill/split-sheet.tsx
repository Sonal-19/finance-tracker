import type { SplitMethod } from "$/lib/utils/split-shares";
import { type ReactNode, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NativeButton } from "@/components/native/button";
import { Segmented } from "@/components/native/segmented";
import { PersonAvatar } from "@/components/person-avatar";
import { RowDivider } from "@/components/row-divider";
import { SymbolView } from "@/components/symbol";
import { SectionLabel } from "@/components/ui";
import { CURRENCY_SYMBOL, formatAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { ANDROID } from "@/lib/platform";
import { useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

/*
 * Step two of the bill sheet: how it's split. A page sheet with the method
 * (Equally · ₹ · % · Shares) on top and everyone in one ticked list, each
 * with their share (and their own value when it isn't equal), plus a
 * search and "Add person".
 */

/** A sheet can't open over the closing modal: wait for it. */
const AFTER_CLOSE_MS = 350;

export const ME = "me";

export const METHODS: { value: SplitMethod; label: string }[] = [
  { value: "equal", label: "Equally" },
  { value: "exact", label: CURRENCY_SYMBOL },
  { value: "percent", label: "%" },
  { value: "shares", label: "Shares" },
];

type Person = { id: number; name: string; linkedUserId?: number | null };

export function SplitSheet(props: {
  open: boolean;
  onClose: () => void;
  people: Person[];
  /** Whose page the bill was opened from: listed with you, above the rest. */
  pinnedId?: number;
  chosen: string[];
  onToggle: (key: string) => void;
  method: SplitMethod;
  onMethod: (m: SplitMethod) => void;
  values: Record<string, string>;
  onValue: (key: string, v: string) => void;
  /** Each chosen key's share in paise. */
  amounts: Record<string, number>;
  error?: string | null;
  /** Under the method, e.g. who paid or a hint. */
  note?: string;
  onAdd?: () => void;
}) {
  const c = useColors();
  const pinned = props.people.find((p) => p.id === props.pinnedId);
  const others = props.people.filter((p) => p !== pinned);
  const on = (k: string) => props.chosen.includes(k);
  const add = props.onAdd
    ? () => {
        haptic("tap");
        props.onClose();
        setTimeout(() => props.onAdd?.(), AFTER_CLOSE_MS);
      }
    : undefined;

  const row = (k: string, name: string, linked: boolean, first: boolean) => {
    const ticked = on(k);
    const amount = props.amounts[k];
    return (
      <ChoiceRow
        first={first}
        left={
          <PersonAvatar
            me={k === ME}
            personId={k === ME ? null : Number(k)}
            name={name}
            linked={linked}
            size={34}
          />
        }
        title={name}
        subtitle={ticked && amount ? formatAmount(amount) : undefined}
        on={ticked}
        mark="circle"
        onPress={() => props.onToggle(k)}
        accessory={
          ticked && props.method !== "equal" ? (
            <TextInput
              value={props.values[k] ?? ""}
              onChangeText={(v) => props.onValue(k, v.replace(/[^0-9.]/g, ""))}
              placeholder={
                props.method === "exact"
                  ? `${CURRENCY_SYMBOL}0`
                  : props.method === "percent"
                    ? "0%"
                    : "1"
              }
              placeholderTextColor={c.muted}
              keyboardType="decimal-pad"
              selectTextOnFocus
              accessibilityLabel={`${name}'s share`}
              style={[
                styles.value,
                { color: c.foreground, backgroundColor: c.surface },
              ]}
            />
          ) : null
        }
      />
    );
  };

  return (
    <Modal
      visible={props.open}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={props.onClose}
    >
      <ListSheet
        title="Split"
        placeholder="Search people"
        items={props.people}
        match={(p, q) => p.name.toLowerCase().includes(q)}
        keyOf={(p) => String(p.id)}
        onClose={props.onClose}
        onAdd={add}
        addLabel="Add person"
        top={
          <View style={styles.top}>
            <Segmented
              style={{ width: "100%", height: 36 }}
              value={props.method}
              options={METHODS}
              onChange={props.onMethod}
            />
            <Text
              style={{
                color: props.error ? c.expense : c.muted,
                fontSize: 13,
                textAlign: "center",
              }}
            >
              {props.error ?? props.note ?? " "}
            </Text>
          </View>
        }
        header={
          <>
            {row(ME, "You", true, true)}
            {pinned
              ? row(
                  String(pinned.id),
                  pinned.name,
                  !!pinned.linkedUserId,
                  false,
                )
              : null}
          </>
        }
        // The rest get their own heading, unless a search mixes everyone.
        restLabel={pinned && others.length ? "EVERYONE ELSE" : undefined}
        rest={others}
        renderItem={(p, i) =>
          row(String(p.id), p.name, !!p.linkedUserId, i === 0)
        }
        empty={(q) =>
          add ? (
            <NativeButton
              label={`Add “${q}”`}
              symbol="person.badge.plus"
              onPress={add}
            />
          ) : null
        }
      />
    </Modal>
  );
}

/** A Settings-style row with a trailing check (one choice) or a filled
 * circle (many). */
function ChoiceRow(props: {
  left: ReactNode;
  title: string;
  subtitle?: string;
  on: boolean;
  mark: "check" | "circle";
  first?: boolean;
  /** Before the mark (e.g. a share's value). */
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
            pressed && !ripple && { backgroundColor: c.border },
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

/** The page sheet: title bar (✓ Done, optional add button), a search
 * field, then the rows in one inset-grouped card. */
function ListSheet<T>(props: {
  title: string;
  placeholder: string;
  items: T[];
  match: (item: T, q: string) => boolean;
  keyOf: (item: T) => string;
  renderItem: (item: T, i: number) => ReactNode;
  header?: ReactNode;
  /** `items` without the ones `header` already shows (all, when searching). */
  rest?: T[];
  restLabel?: string;
  empty?: (q: string) => ReactNode;
  onAdd?: () => void;
  addLabel?: string;
  /** Above the search field. */
  top?: ReactNode;
  onClose: () => void;
}) {
  const c = useColors();
  // Android shows the modal full screen, edge to edge: clear the status bar.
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
          // Only the pinned ones exist: nothing is missing.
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

const styles = StyleSheet.create({
  top: { paddingHorizontal: 16, paddingBottom: 12, gap: 8 },
  value: {
    width: 76,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 16,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  sheet: { flex: 1 },
  sheetHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
  },
  headSlot: { width: 44 },
  sheetTitle: { fontSize: 17, fontWeight: "600", textAlign: "center" },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: 10 },
  list: { padding: 16, paddingBottom: 40 },
  card: { borderRadius: 14, overflow: "hidden", marginBottom: 20 },
  restLabel: { marginBottom: 8 },
  cardMid: { overflow: "hidden" },
  cardTop: { borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  cardBottom: { borderBottomLeftRadius: 14, borderBottomRightRadius: 14 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 54,
  },
  none: { textAlign: "center", marginTop: 40, fontSize: 15 },
});
