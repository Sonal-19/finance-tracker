import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NativeButton } from "@/components/native/button";
import { canUseCamera } from "@/lib/receipt";
import { useScanStore } from "@/lib/scan-store";

type Take = (from: "camera" | "photos") => unknown;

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
      <NativeButton
        variant="plain"
        scheme="dark"
        color="white"
        label="Type it in instead"
        onPress={() => router.replace("/add")}
      />
    </Animated.View>
  );
}

function ScanButton(props: {
  label: string;
  icon: "doc.viewfinder" | "photo";
  onPress: () => void;
  filled?: boolean;
}) {
  return (
    <NativeButton
      wide
      scheme="dark"
      label={props.label}
      symbol={props.icon}
      variant={props.filled ? "prominent" : "glass"}
      color="white"
      ink={props.filled ? "black" : "white"}
      onPress={props.onPress}
      style={styles.btn}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 10, marginTop: 4 },
  btn: { flex: 1 },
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
});
