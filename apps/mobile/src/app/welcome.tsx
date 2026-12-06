import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { type SFSymbol, SymbolView } from "@/components/symbol";
import { type ComponentRef, useRef, useState } from "react";
import {
  Pressable,
  type ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { haptic } from "@/lib/haptics";
import { seedLocal } from "@/lib/local";
import { useSession } from "@/lib/session";
import { useColors } from "@/lib/theme";

import { ANDROID, PHONE } from "@/lib/platform";

const OWL = require("@/assets/images/splash-icon.png");

type Page = {
  title: string;
  body: string;
  symbol?: SFSymbol;
  chips?: { symbol: SFSymbol; label: string }[];
};

const PAGES: Page[] = [
  {
    title: "SpentOwl",
    body: "Every rupee, wisely watched. Log what you spend in two taps and always know where the month is going.",
  },
  {
    symbol: "lock.iphone",
    title: `Yours, on your ${PHONE}`,
    body: "No account needed. Everything works offline and stays on this phone until you decide to sync it.",
    chips: [
      { symbol: "wifi.slash", label: "Works offline" },
      { symbol: "hand.raised.fill", label: "Private" },
      { symbol: "chart.pie.fill", label: "Budgets" },
    ],
  },
  {
    symbol: "person.2.fill",
    title: "Split with your people",
    body: ANDROID
      ? "Share bills, settle up and chat about them, synced across devices. These need a free account, whenever you're ready."
      : "Share bills, settle up and chat about them. Scan receipts and sync across devices. These need a free account, whenever you're ready.",
    chips: [
      { symbol: "arrow.left.arrow.right", label: "Split & settle" },
      ANDROID
        ? { symbol: "bubble.left.fill", label: "Chat" }
        : { symbol: "doc.text.viewfinder", label: "Scan receipts" },
      { symbol: "arrow.triangle.2.circlepath", label: "Sync" },
    ],
  },
  ANDROID
    ? {
        symbol: "wand.and.stars",
        title: "Made for Android",
        body: "Material You takes its colours from your wallpaper. Reminders and split updates arrive as notifications, and every row has a long-press menu.",
        chips: [
          { symbol: "wand.and.stars", label: "Material You" },
          { symbol: "bell.fill", label: "Notifications" },
          { symbol: "hand.draw", label: "Gestures" },
        ],
      }
    : {
        symbol: "square.grid.2x2.fill",
        title: "Built for iPhone",
        body: "Widgets, Siri, Control Center and a Live Activity for today's spending. Quick Add right from your Home Screen.",
        chips: [
          { symbol: "mic.fill", label: "Siri" },
          { symbol: "switch.2", label: "Control Center" },
          { symbol: "bolt.badge.clock", label: "Live Activity" },
        ],
      },
];

/** First launch: what SpentOwl is, then use it right away or sign in. */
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
      <LinearGradient
        colors={[c.hero, c.heroEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView style={styles.flex}>
        <View style={styles.top}>
          {!last ? (
            <Pressable
              hitSlop={12}
              onPress={() =>
                scroll.current?.scrollTo({
                  x: (PAGES.length - 1) * width,
                  animated: true,
                })
              }
            >
              <Text style={styles.skip}>Skip</Text>
            </Pressable>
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
          <Pressable
            onPress={last ? start : next}
            style={({ pressed }) => [
              styles.primary,
              { transform: [{ scale: pressed ? 0.98 : 1 }] },
            ]}
          >
            <Text style={[styles.primaryText, { color: c.heroEnd }]}>
              {last ? "Start without an account" : "Continue"}
            </Text>
          </Pressable>
          <View style={styles.row}>
            <Pressable
              style={styles.secondary}
              onPress={() => {
                haptic("light");
                router.push("/login");
              }}
            >
              <Text style={styles.secondaryText}>Sign in</Text>
            </Pressable>
            <Pressable
              style={styles.secondary}
              onPress={() => {
                haptic("light");
                router.push("/login?mode=signup");
              }}
            >
              <Text style={styles.secondaryText}>Create account</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

function Slide(props: {
  page: Page;
  index: number;
  x: SharedValue<number>;
  width: number;
}) {
  const { page, index, x, width } = props;
  const art = useAnimatedStyle(() => {
    const d = x.value / width - index;
    return {
      opacity: interpolate(Math.abs(d), [0, 0.8], [1, 0], Extrapolation.CLAMP),
      transform: [
        { translateX: d * width * 0.35 },
        {
          scale: interpolate(
            Math.abs(d),
            [0, 1],
            [1, 0.7],
            Extrapolation.CLAMP,
          ),
        },
      ],
    };
  });
  return (
    <View style={[styles.slide, { width }]}>
      <Animated.View style={[styles.art, art]}>
        {page.symbol ? (
          <View style={styles.badge}>
            <SymbolView name={page.symbol} size={64} tintColor="#fff" />
          </View>
        ) : (
          <Image source={OWL} style={styles.owl} contentFit="contain" />
        )}
      </Animated.View>
      <Text style={[styles.title, index === 0 && styles.brand]}>
        {page.title}
      </Text>
      <Text style={styles.body}>{page.body}</Text>
      {page.chips ? (
        <View style={styles.chips}>
          {page.chips.map((chip) => (
            <View key={chip.label} style={styles.chip}>
              <SymbolView name={chip.symbol} size={14} tintColor="#fff" />
              <Text style={styles.chipText}>{chip.label}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Dot(props: { index: number; x: SharedValue<number>; width: number }) {
  const { index, x, width } = props;
  const style = useAnimatedStyle(() => {
    const d = Math.abs(x.value / width - index);
    return {
      width: interpolate(d, [0, 1], [22, 8], Extrapolation.CLAMP),
      opacity: interpolate(d, [0, 1], [1, 0.45], Extrapolation.CLAMP),
    };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { height: 36, alignItems: "flex-end", paddingHorizontal: 20 },
  skip: { color: "rgba(255,255,255,0.85)", fontSize: 16, fontWeight: "600" },
  slide: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 14,
  },
  art: { height: 200, justifyContent: "center", marginBottom: 12 },
  owl: { width: 170, height: 182 },
  badge: {
    width: 150,
    height: 150,
    borderRadius: 40,
    borderCurve: "continuous",
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    color: "#fff",
    fontSize: 30,
    fontWeight: "700",
    textAlign: "center",
  },
  brand: { fontSize: 44, letterSpacing: -1 },
  body: {
    color: "rgba(255,255,255,0.9)",
    fontSize: 17,
    lineHeight: 24,
    textAlign: "center",
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 6,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  chipText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    marginVertical: 16,
  },
  dot: { height: 8, borderRadius: 4, backgroundColor: "#fff" },
  actions: { paddingHorizontal: 24, paddingBottom: 8, gap: 10 },
  primary: {
    backgroundColor: "#fff",
    borderRadius: 16,
    paddingVertical: 17,
    alignItems: "center",
    borderCurve: "continuous",
  },
  primaryText: { fontSize: 17, fontWeight: "700" },
  row: { flexDirection: "row", gap: 10 },
  secondary: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.16)",
    borderCurve: "continuous",
  },
  secondaryText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
