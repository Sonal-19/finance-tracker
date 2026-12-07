import { LinearGradient } from "expo-linear-gradient";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedRef,
  useAnimatedScrollHandler,
  useSharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import {
  dayOfMonth,
  dayShort,
  type Mode,
  monthShort,
  step,
} from "@/lib/periods";
import { useColors } from "@/lib/theme";
import { withAlpha } from "$/lib/utils/theme";

const SLOT = 58;
/** How many periods back the dial reaches. */
const REACH: Record<Exclude<Mode, "all">, number> = {
  day: 180,
  week: 104,
  month: 60,
  year: 12,
};

function labelOf(mode: Exclude<Mode, "all">, first: string) {
  switch (mode) {
    case "day":
      return dayShort(first).toUpperCase();
    case "week":
      return `${dayOfMonth(first)} ${monthShort(first).toUpperCase()}`;
    case "month":
      return first.slice(5, 7) === "01"
        ? first.slice(0, 4)
        : monthShort(first).toUpperCase();
    case "year":
      return first.slice(0, 4);
  }
}

/**
 * The period picker as a tick dial, like the Moon page in Weather: drag
 * the ruler under the fixed pointer to move through days, weeks, months or
 * years (today's on the right); it snaps to each one with a haptic tick.
 * `offset` is 0 for the period today is in, −1 for the one before…
 */
export function PeriodDial(props: {
  mode: Exclude<Mode, "all">;
  today: string;
  offset: number;
  onChange: (offset: number) => void;
}) {
  const c = useColors();
  const { mode, today, offset, onChange } = props;
  const count = REACH[mode];
  const [width, setWidth] = useState(0);
  const ref = useAnimatedRef<Animated.FlatList<number>>();
  const index = useSharedValue(count + offset);
  const settled = useRef(count + offset);

  const slots = useMemo(
    () => Array.from({ length: count + 1 }, (_, i) => i - count),
    [count],
  );
  const firsts = useMemo(
    () => slots.map((n) => step(mode, today, n)),
    [slots, mode, today],
  );

  const tick = useCallback(() => haptic("select"), []);
  const settle = useCallback(
    (i: number) => {
      const clamped = Math.max(0, Math.min(count, i));
      if (clamped === settled.current) return;
      settled.current = clamped;
      onChange(clamped - count);
    },
    [count, onChange],
  );

  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      const i = Math.round(e.contentOffset.x / SLOT);
      if (i !== index.value) {
        index.value = i;
        scheduleOnRN(tick);
      }
    },
    onEndDrag: (e) => {
      if (Math.abs(e.velocity?.x ?? 0) < 0.05)
        scheduleOnRN(settle, Math.round(e.contentOffset.x / SLOT));
    },
    onMomentumEnd: (e) => {
      scheduleOnRN(settle, Math.round(e.contentOffset.x / SLOT));
    },
  });

  // Moved from elsewhere (a chevron, the calendar): follow it.
  useEffect(() => {
    const i = count + offset;
    if (i === settled.current) return;
    settled.current = i;
    index.value = i;
    ref.current?.scrollToOffset({ offset: i * SLOT, animated: true });
  }, [offset, count, ref, index]);

  const pad = Math.max(0, width / 2 - SLOT / 2);
  const fadeFrom = c.background;
  return (
    <View
      style={styles.wrap}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="adjustable"
      accessibilityLabel="Period"
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === "increment" && offset < 0)
          onChange(offset + 1);
        if (e.nativeEvent.actionName === "decrement" && offset > -count)
          onChange(offset - 1);
      }}
    >
      {width ? (
        <Animated.FlatList
          // A new mode starts over at today's period.
          key={mode}
          ref={ref}
          data={slots}
          horizontal
          keyExtractor={(n) => String(n)}
          renderItem={({ item, index: i }) => (
            <Slot
              label={labelOf(mode, firsts[i]!)}
              color={c.foreground}
              muted={c.muted}
              first={item === -count}
            />
          )}
          getItemLayout={(_, i) => ({
            length: SLOT,
            offset: SLOT * i,
            index: i,
          })}
          initialScrollIndex={count + offset}
          contentContainerStyle={{ paddingHorizontal: pad }}
          showsHorizontalScrollIndicator={false}
          snapToInterval={SLOT}
          decelerationRate="fast"
          onScroll={onScroll}
          scrollEventThrottle={16}
          initialNumToRender={Math.ceil(width / SLOT) + 4}
          windowSize={7}
        />
      ) : null}
      <View pointerEvents="none" style={styles.pointer}>
        <SymbolView
          name="arrowtriangle.down.fill"
          size={11}
          tintColor={c.foreground}
        />
        <View style={[styles.needle, { backgroundColor: c.foreground }]} />
      </View>
      <LinearGradient
        pointerEvents="none"
        colors={[fadeFrom, withAlpha(fadeFrom, 0)]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[styles.fade, { left: 0 }]}
      />
      <LinearGradient
        pointerEvents="none"
        colors={[withAlpha(fadeFrom, 0), fadeFrom]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[styles.fade, { right: 0 }]}
      />
    </View>
  );
}

const MINOR = [-0.4, -0.2, 0.2, 0.4];

const Slot = memo(function Slot(props: {
  label: string;
  color: string;
  muted: string;
  first: boolean;
}) {
  return (
    <View style={styles.slot}>
      <View style={styles.ticks}>
        {MINOR.map((k) => (
          <View
            key={k}
            style={[
              styles.minor,
              { left: SLOT / 2 + k * SLOT - 0.5, backgroundColor: props.muted },
            ]}
          />
        ))}
        <View
          style={[
            styles.major,
            { left: SLOT / 2 - 1, backgroundColor: props.color },
          ]}
        />
      </View>
      <Text
        style={[styles.label, { color: props.muted }]}
        numberOfLines={1}
        allowFontScaling={false}
      >
        {props.label}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { height: 62, justifyContent: "flex-end" },
  slot: { width: SLOT, height: 54, alignItems: "center" },
  ticks: { width: SLOT, height: 26 },
  minor: {
    position: "absolute",
    bottom: 0,
    width: 1,
    height: 14,
    borderRadius: 1,
    opacity: 0.55,
  },
  major: {
    position: "absolute",
    bottom: 0,
    width: 2,
    height: 24,
    borderRadius: 1,
  },
  label: {
    marginTop: 7,
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.4,
  },
  pointer: {
    position: "absolute",
    top: 0,
    left: "50%",
    marginLeft: -6,
    width: 12,
    alignItems: "center",
  },
  needle: { width: 2, height: 22, borderRadius: 1, marginTop: -2 },
  fade: { position: "absolute", top: 0, bottom: 0, width: 56 },
});
