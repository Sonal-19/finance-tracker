import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";

import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { useCreateAndPick } from "@/lib/pick-return";
import { pressedStyle, rippleClip, useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

import { Chip, Grid, type PickerCategory } from "./category-grid";
import { styles } from "./category-grid.styles";
import { EntityIcon } from "./ui";

const QUICK = 6;

export function CategoryPicker(props: {
  categories: PickerCategory[];
  value: number | null;
  onChange: (id: number | null) => void;
  autoLabel?: string;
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
