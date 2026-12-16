import { type ReactNode, useMemo, useState } from "react";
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
import { RowDivider } from "@/components/row-divider";
import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { ANDROID } from "@/lib/platform";
import { pressedStyle, rippleClip, useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";
import { Avatar, EntityIcon } from "../ui";

/*
 * The bill sheet's Group and "Split between" choices, built like
 * `CategoryPicker`: one row with what's chosen (tap for the full,
 * searchable list in a page sheet) and a single scrolling line of quick
 * chips, so a long list of people or groups never fills the form.
 */

/** How many people / groups get a one-tap chip. */
const QUICK = 6;
/** A sheet can't open over the closing modal: wait for it. */
const AFTER_CLOSE_MS = 350;

export const ME = "me";

type Group = {
  id: number;
  name: string;
  icon?: string | null;
  color?: string | null;
  members: { id: number }[];
};

export function GroupPicker(props: {
  groups: Group[];
  value: number | null;
  onChange: (id: number | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = props.groups.find((g) => g.id === props.value);
  const quick = props.groups.slice(0, QUICK);
  if (selected && !quick.includes(selected)) quick.unshift(selected);

  const pick = (id: number | null) => {
    haptic("select");
    props.onChange(id);
    setOpen(false);
  };

  return (
    <View style={styles.wrap}>
      <FieldRow
        onPress={() => setOpen(true)}
        label={`Group: ${selected?.name ?? "No group"}. Choose`}
        icon={
          selected ? (
            <EntityIcon
              icon={selected.icon}
              color={selected.color}
              name={selected.name}
              size={34}
            />
          ) : (
            <EmptyIcon symbol="person.3" />
          )
        }
        text={selected?.name ?? "No group"}
        count={props.groups.length}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.quick}
        keyboardShouldPersistTaps="handled"
      >
        <Chip
          label="No group"
          on={props.value === null}
          onPress={() => pick(null)}
        />
        {quick.map((g) => (
          <Chip
            key={g.id}
            label={g.name}
            color={g.color}
            on={g.id === props.value}
            onPress={() => pick(g.id)}
          />
        ))}
      </ScrollView>

      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setOpen(false)}
      >
        <ListSheet
          title="Group"
          placeholder="Search groups"
          items={props.groups}
          match={(g, q) => g.name.toLowerCase().includes(q)}
          keyOf={(g) => String(g.id)}
          onClose={() => setOpen(false)}
          header={
            <ChoiceRow
              first
              left={<EmptyIcon symbol="person.crop.circle" />}
              title="No group"
              on={props.value === null}
              mark="check"
              onPress={() => pick(null)}
            />
          }
          renderItem={(g, i) => (
            <ChoiceRow
              first={i === 0}
              left={
                <EntityIcon
                  icon={g.icon}
                  color={g.color}
                  name={g.name}
                  size={34}
                />
              }
              title={g.name}
              subtitle={`${g.members.length} ${g.members.length === 1 ? "person" : "people"}`}
              on={g.id === props.value}
              mark="check"
              onPress={() => pick(g.id)}
            />
          )}
        />
      </Modal>
    </View>
  );
}

type Person = { id: number; name: string; linkedUserId?: number | null };

/**
 * Who shares the bill (you plus anyone ticked). `onAdd` offers "Add
 * person" (on the quick line and in the sheet's bar); the new person comes
 * back ticked through the caller's `useCreateAndPick`.
 */
export function PeoplePicker(props: {
  people: Person[];
  chosen: string[];
  onToggle: (key: string) => void;
  onAdd?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const on = (k: string) => props.chosen.includes(k);
  const others = props.people.filter((p) => on(String(p.id)));
  // Ticked people first on the quick line, so what's chosen is visible.
  const quick = useMemo(() => {
    const picked = props.people.filter((p) => on(String(p.id)));
    const rest = props.people.filter((p) => !on(String(p.id)));
    return [...picked, ...rest.slice(0, Math.max(0, QUICK - picked.length))];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.people, props.chosen]);

  const summary = [
    ...(on(ME) ? ["You"] : []),
    ...others.map((p) => p.name),
  ].join(", ");

  const add = props.onAdd
    ? () => {
        haptic("tap");
        if (!open) return props.onAdd?.();
        setOpen(false);
        setTimeout(() => props.onAdd?.(), AFTER_CLOSE_MS);
      }
    : undefined;

  return (
    <View style={styles.wrap}>
      <FieldRow
        onPress={() => setOpen(true)}
        label={`Split between: ${summary || "nobody"}. Choose`}
        icon={
          others.length ? (
            <Avatar
              name={others[0]!.name}
              linked={!!others[0]!.linkedUserId}
              size={34}
            />
          ) : (
            <EmptyIcon symbol="person.2" />
          )
        }
        text={summary || "Choose people"}
        dim={!summary}
        count={props.people.length + 1}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.quick}
        keyboardShouldPersistTaps="handled"
      >
        <Chip label="You" on={on(ME)} onPress={() => props.onToggle(ME)} />
        {quick.map((p) => (
          <Chip
            key={p.id}
            label={p.name}
            on={on(String(p.id))}
            onPress={() => props.onToggle(String(p.id))}
          />
        ))}
        {add ? <Chip label="+ Add person" on={false} onPress={add} /> : null}
      </ScrollView>

      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setOpen(false)}
      >
        <ListSheet
          title="Split between"
          placeholder="Search people"
          items={props.people}
          match={(p, q) => p.name.toLowerCase().includes(q)}
          keyOf={(p) => String(p.id)}
          onClose={() => setOpen(false)}
          onAdd={add}
          addLabel="Add person"
          header={
            <ChoiceRow
              first
              left={<Avatar name="You" linked size={34} />}
              title="You"
              on={on(ME)}
              mark="circle"
              onPress={() => props.onToggle(ME)}
            />
          }
          renderItem={(p, i) => (
            <ChoiceRow
              first={i === 0}
              left={
                <Avatar name={p.name} linked={!!p.linkedUserId} size={34} />
              }
              title={p.name}
              on={on(String(p.id))}
              mark="circle"
              onPress={() => props.onToggle(String(p.id))}
            />
          )}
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
    </View>
  );
}

function FieldRow(props: {
  icon: ReactNode;
  text: string;
  count: number;
  label: string;
  dim?: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  const ripple = useRipple();
  return (
    <Pressable
      onPress={() => {
        haptic("tap");
        props.onPress();
      }}
      android_ripple={ripple}
      style={({ pressed }) => [
        styles.field,
        { backgroundColor: c.card },
        rippleClip,
        pressedStyle(pressed, 0.7),
      ]}
      accessibilityRole="button"
      accessibilityLabel={props.label}
    >
      {props.icon}
      <Text
        style={[
          styles.fieldText,
          { color: props.dim ? c.muted : c.foreground },
        ]}
        numberOfLines={1}
      >
        {props.text}
      </Text>
      <Text style={{ color: c.muted, fontSize: 14 }}>{props.count} ›</Text>
    </Pressable>
  );
}

function EmptyIcon({
  symbol,
}: {
  symbol: "person.3" | "person.2" | "person.crop.circle";
}) {
  const c = useColors();
  return (
    <View style={[styles.emptyIcon, { borderColor: c.border }]}>
      <SymbolView name={symbol} size={16} tintColor={c.muted} />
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
      onPress={() => {
        haptic("select");
        props.onPress();
      }}
      style={[
        rippleClip,
        styles.chip,
        {
          backgroundColor: props.on ? fill : c.card,
          borderColor: props.on ? fill : c.border,
        },
      ]}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: props.on }}
    >
      {props.color && !props.on ? (
        <View style={[styles.dot, { backgroundColor: props.color }]} />
      ) : null}
      <Text
        style={[
          styles.chipText,
          // Group colours are picked to carry white text, like categories.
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

/** A Settings-style row with a trailing check (one choice) or a filled
 * circle (many). */
function ChoiceRow(props: {
  left: ReactNode;
  title: string;
  subtitle?: string;
  on: boolean;
  mark: "check" | "circle";
  first?: boolean;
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
  empty?: (q: string) => ReactNode;
  onAdd?: () => void;
  addLabel?: string;
  onClose: () => void;
}) {
  const c = useColors();
  // Android shows the modal full screen, edge to edge: clear the status bar.
  const top = useSafeAreaInsets().top;
  const [q, setQ] = useState("");
  const s = q.trim().toLowerCase();
  const shown = s ? props.items.filter((x) => props.match(x, s)) : props.items;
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
            <View style={[styles.card, { backgroundColor: c.card }]}>
              {props.header}
            </View>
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
          <View style={{ alignItems: "center", gap: 14 }}>
            <Text style={[styles.none, { color: c.muted }]}>
              {s ? `Nothing matches “${q.trim()}”` : "Nothing here yet"}
            </Text>
            {s ? props.empty?.(q.trim()) : null}
          </View>
        }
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
