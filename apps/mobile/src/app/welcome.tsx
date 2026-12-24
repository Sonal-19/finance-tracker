import { router } from "expo-router";
import { type ComponentRef, useRef, useState } from "react";
import {
  type ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  useAnimatedScrollHandler,
  useSharedValue,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { NativeButton } from "@/components/native/button";
import { Dot, PAGES, Slide } from "@/components/welcome/slides";
import { styles } from "@/components/welcome/slides.styles";
import { gradient } from "@/lib/gradient";
import { haptic } from "@/lib/haptics";
import { seedLocal } from "@/lib/local";
import { useSession } from "@/lib/session";
import { useColors } from "@/lib/theme";

export default function WelcomeScreen() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const startGuest = useSession((s) => s.startGuest);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const x = useSharedValue(0);
  const [page, setPage] = useState(0);
  const last = page === PAGES.length - 1;

  const onScroll = useAnimatedScrollHandler((e) => {
    x.value = e.contentOffset.x;
  });

  const next = () => {
    haptic("light");
    scroll.current?.scrollTo({ x: (page + 1) * width, animated: true });
  };

  const start = () => {
    haptic("success");
    seedLocal();
    startGuest();
  };

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <View style={[StyleSheet.absoluteFill, gradient([c.hero, c.heroEnd])]} />
      <SafeAreaView style={styles.flex}>
        <View style={styles.top}>
          {!last ? (
            <NativeButton
              variant="plain"
              scheme="dark"
              color="white"
              label="Skip"
              onPress={() =>
                scroll.current?.scrollTo({
                  x: (PAGES.length - 1) * width,
                  animated: true,
                })
              }
            />
          ) : null}
        </View>

        <Animated.ScrollView
          ref={scroll as never}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={16}
          onMomentumScrollEnd={(e) => {
            const p = Math.round(e.nativeEvent.contentOffset.x / width);
            if (p !== page) haptic("select");
            setPage(p);
          }}
          style={styles.flex}
        >
          {PAGES.map((p, i) => (
            <Slide key={p.title} page={p} index={i} x={x} width={width} />
          ))}
        </Animated.ScrollView>

        <View style={styles.dots}>
          {PAGES.map((p, i) => (
            <Dot key={p.title} index={i} x={x} width={width} />
          ))}
        </View>

        <View style={styles.actions}>
          <NativeButton
            wide
            label={last ? "Start without an account" : "Continue"}
            color="white"
            ink={c.heroEnd}
            onPress={last ? start : next}
          />
          <View style={styles.row}>
            <NativeButton
              wide
              variant="glass"
              scheme="dark"
              color="white"
              label="Sign in"
              onPress={() => router.push("/login")}
              style={styles.flex}
            />
            <NativeButton
              wide
              variant="glass"
              scheme="dark"
              color="white"
              label="Create account"
              onPress={() => router.push("/login?mode=signup")}
              style={styles.flex}
            />
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}
