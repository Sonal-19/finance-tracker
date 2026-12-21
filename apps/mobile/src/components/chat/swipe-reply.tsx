import { type ReactNode, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { HintBubble } from "@/components/hint-bubble";
import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { useHint } from "@/lib/hints";
import { useColors } from "@/lib/theme";

/** How far a message must be pulled to reply (points). */
const REPLY_AT = 56;
const MAX = 90;

const buzz = () => haptic("medium");

/**
 * Swipe a message right to reply, as in other chat apps: the bubble follows
 * the finger (with resistance), a reply arrow fades in behind it, a tick of
 * haptics says "far enough", and letting go springs it back and replies.
 * Vertical drags stay with the list; off while `enabled` is false.
 */
export function SwipeReply(props: {
  children: ReactNode;
  onReply: () => void;
  enabled: boolean;
}) {
  const c = useColors();
  const x = useSharedValue(0);
  const armed = useSharedValue(false);
  const { onReply } = props;
  const hint = useHint("chat-reply", props.enabled);

  // First time on this phone: the newest message slides out to show the
  // reply arrow, twice, with a caption.
  useEffect(() => {
    if (!hint.show) return;
    const out = () => withTiming(REPLY_AT, { duration: 380 });
    const back = () => withSpring(0, { damping: 20, stiffness: 260 });
    x.set(
      withSequence(
        withDelay(800, out()),
        withDelay(500, back()),
        withDelay(400, out()),
        withDelay(500, back()),
      ),
    );
    const t = setTimeout(hint.done, 4200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hint.show]);

  const pan = usePanGesture({
    enabled: props.enabled,
    activeOffsetX: 12,
    failOffsetX: -12,
    failOffsetY: [-10, 10],
    onUpdate: (e) => {
      "worklet";
      const t = Math.max(0, e.translationX);
      // Full speed to the threshold, then resistance.
      x.set(t < REPLY_AT ? t : Math.min(MAX, REPLY_AT + (t - REPLY_AT) / 3));
      const over = x.value >= REPLY_AT;
      if (over !== armed.value) {
        armed.set(over);
        if (over) scheduleOnRN(buzz);
      }
    },
    onFinalize: () => {
      "worklet";
      if (armed.value) scheduleOnRN(onReply);
      armed.set(false);
      x.set(withSpring(0, { damping: 20, stiffness: 260 }));
    },
  });

  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
  }));
  const icon = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, [12, REPLY_AT], [0, 1], "clamp"),
    transform: [
      { scale: interpolate(x.value, [12, REPLY_AT], [0.5, 1], "clamp") },
    ],
  }));

  return (
    <GestureDetector gesture={pan}>
      <View>
        <Animated.View style={[styles.icon, icon]} pointerEvents="none">
          <View style={[styles.circle, { backgroundColor: c.card }]}>
            <SymbolView
              name="arrowshape.turn.up.left.fill"
              size={16}
              tintColor={c.primary}
            />
          </View>
        </Animated.View>
        <Animated.View style={slide}>{props.children}</Animated.View>
        {hint.show ? (
          <HintBubble text="Swipe a message right to reply" />
        ) : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  icon: {
    position: "absolute",
    left: 4,
    top: 0,
    bottom: 0,
    justifyContent: "center",
  },
  circle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
});
