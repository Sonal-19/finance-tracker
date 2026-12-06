import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SymbolView } from "@/components/symbol";
import { formatAmount, toAmount } from "@/lib/format";
import { PHONE } from "@/lib/platform";
import { useScanStore } from "@/lib/scan-store";
import { useIsGuest } from "@/lib/session";
import { onColor } from "$/lib/utils/theme";
import { GLOW, HEADER } from "./geometry";

/** Close, what's happening now, and "scan again". */
export function ScanHeader(props: {
  onClose: () => void;
  onAgain: () => void;
}) {
  const insets = useSafeAreaInsets();
  const phase = useScanStore((s) => s.phase);
  const words = useScanStore((s) => s.scan?.words.length ?? 0);
  const checked = useScanStore((s) => !!s.ai);
  const hasImage = useScanStore((s) => !!s.image);

  const text =
    phase === "turning"
      ? "Turning it upright…"
      : phase === "cropping"
        ? "Cropping to the bill…"
        : phase === "reading"
          ? `Reading on your ${PHONE}…`
          : phase === "found"
            ? `Found ${words} words`
            : phase === "thinking"
              ? "AI is checking…"
              : phase === "saved"
                ? "Added"
                : phase === "review"
                  ? checked
                    ? "Checked by AI"
                    : "Here's what it says"
                  : "";

  return (
    <View style={[styles.header, { top: insets.top }]}>
      <Pressable
        hitSlop={12}
        onPress={props.onClose}
        accessibilityRole="button"
        accessibilityLabel="Close"
        style={styles.round}
      >
        <SymbolView name="xmark" size={16} tintColor="#fff" weight="bold" />
      </Pressable>
      {text ? (
        <Animated.View
          key={text}
          entering={FadeIn.duration(220)}
          exiting={FadeOut.duration(120)}
          style={styles.status}
        >
          {phase === "thinking" || (phase === "review" && checked) ? (
            <SymbolView name="sparkles" size={14} tintColor={GLOW[0]} />
          ) : null}
          <Text style={styles.statusText} numberOfLines={1}>
            {text}
          </Text>
        </Animated.View>
      ) : (
        <View />
      )}
      {hasImage && (phase === "review" || phase === "error") ? (
        <Pressable
          hitSlop={12}
          onPress={props.onAgain}
          accessibilityRole="button"
          accessibilityLabel="Scan again"
          style={styles.round}
        >
          <SymbolView
            name="arrow.counterclockwise"
            size={16}
            tintColor="#fff"
            weight="bold"
          />
        </Pressable>
      ) : (
        // Same width as the close button so the status stays centred; empty.
        <View style={styles.spacer} />
      )}
    </View>
  );
}

/** The tick after saving. */
export function SavedOverlay(props: { tint: string; reduce: boolean }) {
  const guest = useIsGuest();
  const amount = useScanStore((s) => s.amount);
  const note = useScanStore((s) => s.note);
  return (
    <Animated.View
      entering={props.reduce ? FadeIn : ZoomIn.springify()}
      style={styles.savedWrap}
      pointerEvents="none"
    >
      <View style={[styles.savedBadge, { backgroundColor: props.tint }]}>
        <SymbolView
          name="checkmark"
          size={34}
          tintColor={onColor(props.tint)}
          weight="bold"
        />
      </View>
      <Text style={styles.savedText}>
        {formatAmount(toAmount(amount))}
        {note ? ` · ${note.split(" · ")[0]}` : ""}
      </Text>
      {!guest ? <Text style={styles.savedSub}>Receipt attached</Text> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  header: {
    position: "absolute",
    left: 16,
    right: 16,
    height: HEADER,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    zIndex: 5,
  },
  spacer: { width: 36, height: 36 },
  round: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  status: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.12)",
    maxWidth: "70%",
  },
  statusText: { color: "#fff", fontSize: 15, fontWeight: "600" },
  savedWrap: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
  },
  savedBadge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  savedText: { color: "#fff", fontSize: 20, fontWeight: "700" },
  savedSub: { color: "rgba(255,255,255,0.7)", fontSize: 15 },
});
