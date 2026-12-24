import { withAlpha } from "$/lib/utils/color-math";
import { type ReactNode, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { EntityIcon } from "@/components/entity-icon";
import { NativeButton } from "@/components/native/button";
import { SymbolView, type SymbolViewProps } from "@/components/symbol";
import { formatAmount } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { easeLayout } from "@/lib/motion";
import { pressedStyle, rippleClip, useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

import { styles } from "./categories-module.styles";

export function Module(props: {
  title: string;
  icon: SymbolViewProps["name"];
  right?: ReactNode;
  children: ReactNode;
  style?: object;
}) {
  const c = useColors();
  return (
    <Animated.View
      layout={easeLayout}
      style={[styles.module, { backgroundColor: c.card }, props.style]}
    >
      <View style={styles.moduleHead}>
        <SymbolView name={props.icon} size={12} tintColor={c.muted} />
        <Text style={[styles.moduleTitle, { color: c.muted }]}>
          {props.title.toUpperCase()}
        </Text>
        <View style={{ flex: 1 }} />
        {props.right}
      </View>
      {props.children}
    </Animated.View>
  );
}

export type CategoryTotal = {
  id: number;
  name: string;
  icon?: string | null;
  color: string | null;
  total: number;
  count: number;
};

const TOP = 5;

export function CategoriesModule(props: {
  title: string;
  categories: CategoryTotal[];
  selected: number[];
  onToggle: (id: number) => void;
}) {
  const c = useColors();
  const ripple = useRipple();
  const [all, setAll] = useState(false);
  const { categories, selected } = props;
  const total = categories.reduce((s, x) => s + x.total, 0) || 1;
  const rows = categories.filter(
    (x, i) => all || i < TOP || selected.includes(x.id),
  );
  return (
    <Module title={props.title} icon="chart.pie.fill">
      <View style={styles.share} accessible={false}>
        {categories.map((x) => (
          <View
            key={x.id}
            style={{
              flex: x.total,
              minWidth: 2,
              backgroundColor: x.color ?? c.muted,
              opacity: selected.length && !selected.includes(x.id) ? 0.3 : 1,
            }}
          />
        ))}
      </View>
      <View>
        {rows.map((x) => {
          const on = selected.includes(x.id);
          const share = Math.round((x.total / total) * 100);
          return (
            <Pressable
              key={x.id}
              onPress={() => {
                haptic("select");
                props.onToggle(x.id);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${x.name}, ${formatAmount(x.total)}, ${share}%`}
              accessibilityHint="Shows only its entries"
              android_ripple={ripple}
              style={({ pressed }) => [
                styles.catRow,
                on && {
                  backgroundColor: withAlpha(x.color ?? c.primary, 0.14),
                },
                rippleClip,
                pressedStyle(pressed),
              ]}
            >
              <EntityIcon
                icon={x.icon}
                name={x.name}
                color={x.color}
                size={34}
              />
              <View style={styles.flex}>
                <Text
                  style={[styles.catName, { color: c.foreground }]}
                  numberOfLines={1}
                >
                  {x.name}
                </Text>
                <Text style={[styles.small, { color: c.muted }]}>
                  {x.count} {x.count === 1 ? "entry" : "entries"}
                </Text>
              </View>
              <View style={styles.catEnd}>
                <Text style={[styles.catAmount, { color: c.foreground }]}>
                  {formatAmount(x.total)}
                </Text>
                <Text style={[styles.small, { color: c.muted }]}>
                  {share || "<1"}%
                </Text>
              </View>
              {on ? (
                <SymbolView
                  name="checkmark.circle.fill"
                  size={18}
                  tintColor={c.primary}
                />
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {categories.length > TOP ? (
        <NativeButton
          variant="plain"
          size="small"
          label={all ? "Show fewer" : `Show all ${categories.length}`}
          onPress={() => setAll((v) => !v)}
          style={styles.more}
        />
      ) : null}
    </Module>
  );
}
