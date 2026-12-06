import { Image } from "expo-image";
import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useAppUpdate } from "@/lib/app-update";
import { ANDROID } from "@/lib/platform";
import { useColors } from "@/lib/theme";

/**
 * Blocks the app while the store has a newer version (`useAppUpdate`). On
 * Android Play's own update screen comes first; this shows when it was
 * dismissed or couldn't run. Back does nothing: the only way on is Update.
 */
export function ForceUpdate() {
  const { required, update } = useAppUpdate();
  const c = useColors();
  const [busy, setBusy] = useState(false);

  if (!required) return null;

  const onUpdate = async () => {
    setBusy(true);
    try {
      await update();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {}}
    >
      <View
        accessibilityRole="alert"
        style={[styles.root, { backgroundColor: c.background }]}
      >
        <Image
          source={require("../../assets/images/icon.png")}
          style={styles.icon}
          accessibilityIgnoresInvertColors
        />
        <Text style={[styles.title, { color: c.foreground }]}>
          Update required
        </Text>
        <Text style={[styles.body, { color: c.muted }]}>
          A new version of SpentOwl is out. Update to keep using the app; your
          entries waiting to sync are kept.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => void onUpdate()}
          disabled={busy}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: c.primary, opacity: pressed || busy ? 0.8 : 1 },
          ]}
        >
          {busy ? (
            <ActivityIndicator color={c.onPrimary} />
          ) : (
            <Text style={[styles.buttonText, { color: c.onPrimary }]}>
              {ANDROID ? "Update now" : "Update on the App Store"}
            </Text>
          )}
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 16,
  },
  icon: { width: 96, height: 96, borderRadius: 24, marginBottom: 8 },
  title: { fontSize: 26, fontWeight: "700", textAlign: "center" },
  body: { fontSize: 16, lineHeight: 22, textAlign: "center", maxWidth: 340 },
  button: {
    marginTop: 12,
    alignSelf: "stretch",
    maxWidth: 360,
    width: "100%",
    minHeight: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontSize: 17, fontWeight: "600" },
});
