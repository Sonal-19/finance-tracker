import { Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { SymbolView, type SymbolViewProps } from "@/components/symbol";
import { formatAmountShort } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { easeLayout } from "@/lib/motion";
import { pressedStyle, rippleClip, useRipple } from "@/lib/press";
import { useColors } from "@/lib/theme";

import { Module } from "./categories-module";
import { styles } from "./categories-module.styles";

export function FlowCard(props: { income: number; expense: number }) {
  const c = useColors();
  const { income, expense } = props;
  const net = income - expense;
  const side = (label: string, value: number, color: string, end = false) => (
    <View style={[styles.flowSide, end && styles.flowEnd]}>
      <View style={styles.flowLabel}>
        <View style={[styles.flowDot, { backgroundColor: color }]} />
        <Text style={[styles.small, { color: c.muted }]}>{label}</Text>
      </View>
      <Text
        style={[styles.flowValue, { color: c.foreground }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {formatAmountShort(value)}
      </Text>
    </View>
  );
  return (
    <Module title="Money in and out" icon="arrow.left.arrow.right">
      <View style={styles.flowRow}>
        {side("In", income, c.income)}
        {side("Out", expense, c.expense, true)}
      </View>
      <View style={styles.flowBar}>
        <Animated.View
          layout={easeLayout}
          style={[styles.flowPart, { flex: income, backgroundColor: c.income }]}
        />
        <Animated.View
          layout={easeLayout}
          style={[
            styles.flowPart,
            { flex: expense, backgroundColor: c.expense },
          ]}
        />
      </View>
      <Text style={[styles.flowNote, { color: c.muted }]}>
        {net >= 0 ? (
          <>
            You kept{" "}
            <Text style={[styles.strong, { color: c.income }]}>
              {formatAmountShort(net)}
            </Text>
            , {Math.round((net / income) * 100)}% of what came in
          </>
        ) : (
          <>
            <Text style={[styles.strong, { color: c.expense }]}>
              {formatAmountShort(-net)}
            </Text>{" "}
            more went out than came in
          </>
        )}
      </Text>
    </Module>
  );
}

export type Highlight = {
  title: string;
  icon: SymbolViewProps["name"];
  value: string;
  sub?: string;
  onPress?: () => void;
};

export function Highlights({ items }: { items: Highlight[] }) {
  const c = useColors();
  const ripple = useRipple();
  return (
    <View style={styles.tiles}>
      {items.map((t) => (
        <Pressable
          key={t.title}
          disabled={!t.onPress}
          android_ripple={ripple}
          onPress={() => {
            haptic("tap");
            t.onPress?.();
          }}
          accessible
          accessibilityRole={t.onPress ? "button" : undefined}
          style={({ pressed }) => [
            styles.tile,
            { backgroundColor: c.card },
            rippleClip,
            pressedStyle(pressed),
          ]}
        >
          <View style={styles.moduleHead}>
            <SymbolView name={t.icon} size={12} tintColor={c.muted} />
            <Text
              style={[styles.moduleTitle, styles.flex, { color: c.muted }]}
              numberOfLines={1}
            >
              {t.title.toUpperCase()}
            </Text>
            {t.onPress ? (
              <SymbolView name="chevron.right" size={11} tintColor={c.muted} />
            ) : null}
          </View>
          <Text
            style={[styles.tileValue, { color: c.foreground }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {t.value}
          </Text>
          {t.sub ? (
            <Text style={[styles.small, { color: c.muted }]} numberOfLines={1}>
              {t.sub}
            </Text>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}
