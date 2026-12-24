import { Image } from "expo-image";
import { Text, View } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
} from "react-native-reanimated";

import { type SFSymbol, SymbolView } from "@/components/symbol";
import { ANDROID, PHONE } from "@/lib/platform";

import { styles } from "./slides.styles";

const OWL = require("@/assets/images/splash-icon.png");

type Page = {
  title: string;
  body: string;
  symbol?: SFSymbol;
  chips?: { symbol: SFSymbol; label: string }[];
};

export const PAGES: Page[] = [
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
        body: "Pick an accent, or let Material You match your wallpaper. Reminders and split updates arrive as notifications, and every row has a long-press menu.",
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

export function Slide(props: {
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

export function Dot(props: {
  index: number;
  x: SharedValue<number>;
  width: number;
}) {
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
