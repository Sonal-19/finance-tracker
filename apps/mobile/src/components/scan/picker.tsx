import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { ANDROID } from "@/lib/platform";
import { aiStatus, canUseCamera } from "@/lib/receipt";
import { useScanStore } from "@/lib/scan-store";
import { GLOW } from "./geometry";

type Take = (from: "camera" | "photos") => void;

/** Before a photo: camera or Photos (the Simulator has no camera). */
export function Picker(props: { onTake: Take }) {
  const status = aiStatus();
  const camera = canUseCamera();
  return (
    <Animated.View entering={FadeIn} style={styles.pick}>
      <View style={styles.pickIcon}>
        <LinearGradient
          colors={[...GLOW]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <SymbolView name="doc.text.viewfinder" size={40} tintColor="#fff" />
      </View>
      <Text style={styles.pickTitle}>Scan a receipt</Text>
      <Text style={styles.pickText}>
        {ANDROID
          ? status === "available"
            ? "Read on your phone, then checked by AI on SpentOwl's server."
            : "Read on your phone, even offline. Nothing leaves it until you save."
          : "Read on your iPhone, even offline. Nothing leaves it until you save."}
      </Text>
      {status === "available" ? (
        <View style={styles.aiNote}>
          <SymbolView name="sparkles" size={14} tintColor={GLOW[0]} />
          <Text style={styles.aiNoteText}>AI double-checks what's read</Text>
        </View>
      ) : status === "appleIntelligenceNotEnabled" ? (
        <Text style={styles.aiOff}>
          Turn on AI in your iPhone's Settings for smarter reading.
        </Text>
      ) : null}
      <View style={styles.pickButtons}>
        {camera ? (
          <ScanButton
            label="Scan with camera"
            icon="doc.viewfinder"
            onPress={() => props.onTake("camera")}
            filled
          />
        ) : null}
        <ScanButton
          label="Choose a photo"
          icon="photo.on.rectangle"
          onPress={() => props.onTake("photos")}
          filled={!camera}
        />
      </View>
    </Animated.View>
  );
}

/** Couldn't read it: try again, or type it in. */
export function ErrorCard(props: { onTake: Take }) {
  const insets = useSafeAreaInsets();
  const error = useScanStore((s) => s.error);
  return (
    <Animated.View
      entering={FadeInDown}
      style={[styles.errorCard, { bottom: insets.bottom + 24 }]}
    >
      <Text style={styles.errorText}>{error}</Text>
      <View style={styles.row}>
        {canUseCamera() ? (
          <ScanButton
            label="Scan again"
            icon="doc.viewfinder"
            onPress={() => props.onTake("camera")}
          />
        ) : null}
        <ScanButton
          label="Choose photo"
          icon="photo"
          onPress={() => props.onTake("photos")}
        />
      </View>
      <Pressable onPress={() => router.replace("/add")} hitSlop={8}>
        <Text style={styles.link}>Type it in instead</Text>
      </Pressable>
    </Animated.View>
  );
}

function ScanButton(props: {
  label: string;
  icon: "doc.viewfinder" | "photo" | "photo.on.rectangle";
  onPress: () => void;
  filled?: boolean;
}) {
  const fg = props.filled ? "#000" : "#fff";
  return (
    <Pressable
      onPress={() => {
        haptic("tap");
        props.onPress();
      }}
      style={({ pressed }) => [
        styles.btn,
        props.filled ? styles.btnFilled : styles.btnPlain,
        { opacity: pressed ? 0.75 : 1 },
      ]}
    >
      <SymbolView name={props.icon} size={18} tintColor={fg} />
      <Text style={[styles.btnText, { color: fg }]}>{props.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pick: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    gap: 14,
  },
  pickIcon: {
    width: 88,
    height: 88,
    borderRadius: 26,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  pickTitle: { color: "#fff", fontSize: 28, fontWeight: "800" },
  pickText: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 16,
    textAlign: "center",
    lineHeight: 22,
  },
  aiNote: { flexDirection: "row", alignItems: "center", gap: 6 },
  aiNoteText: { color: "#fff", fontSize: 14, fontWeight: "600" },
  aiOff: { color: "rgba(255,255,255,0.6)", fontSize: 13, textAlign: "center" },
  pickButtons: { alignSelf: "stretch", gap: 10, marginTop: 18 },
  row: { flexDirection: "row", gap: 10, marginTop: 4 },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 16,
    paddingVertical: 15,
    paddingHorizontal: 18,
  },
  btnFilled: { backgroundColor: "#fff" },
  btnPlain: { backgroundColor: "rgba(255,255,255,0.14)" },
  btnText: { fontSize: 17, fontWeight: "700" },
  errorCard: {
    position: "absolute",
    left: 20,
    right: 20,
    padding: 18,
    borderRadius: 22,
    backgroundColor: "rgba(28,28,30,0.96)",
    gap: 14,
    alignItems: "center",
  },
  errorText: { color: "#fff", fontSize: 16, textAlign: "center" },
  link: { color: "rgba(255,255,255,0.75)", fontSize: 15, fontWeight: "600" },
});
