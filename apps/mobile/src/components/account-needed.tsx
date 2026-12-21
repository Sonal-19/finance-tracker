import { router } from "expo-router";
import { Alert, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { NativeButton } from "@/components/native/button";
import { type SFSymbol, SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { PHONE } from "@/lib/platform";
import { canUseCamera, pickReceiptPhoto, scanWithCamera } from "@/lib/receipt";
import { handOffPhoto } from "@/lib/scan-store";
import { isGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";

/** Opens sign-in / sign-up as a sheet, saying why it's needed. */
export function askForAccount(
  reason: string,
  mode: "signin" | "signup" = "signup",
) {
  haptic("light");
  router.push({ pathname: "/login", params: { mode, reason } });
}

export const SCAN_REASON =
  "Scan receipts with AI and keep the photo with each entry.";

/**
 * The receipt scan: the camera (or Photos) opens right over the current
 * screen, and the scan screen comes up only with a photo to read, so
 * cancelling leaves things as they were. Without a camera (the Simulator)
 * it's Photos. Someone without an account gets the sign-up sheet instead.
 * `replace` swaps the current screen (the add sheet) for the scan.
 */
let picking = false;
export async function openScan(
  params: { source: "camera" | "photos" },
  how: "push" | "replace" = "push",
) {
  if (isGuest()) return askForAccount(SCAN_REASON);
  if (picking) return;
  const from =
    params.source === "camera" && canUseCamera() ? "camera" : "photos";
  picking = true;
  try {
    const image = await (from === "camera"
      ? scanWithCamera()
      : pickReceiptPhoto());
    if (!image) return;
    handOffPhoto(image, from);
    const href = { pathname: "/scan" as const, params: { source: "handed" } };
    if (how === "replace") router.replace(href);
    else router.push(href);
  } catch (e) {
    Alert.alert(
      from === "camera" ? "Couldn't open the camera" : "Couldn't open Photos",
      e instanceof Error ? e.message : undefined,
    );
  } finally {
    picking = false;
  }
}

/**
 * Shown in account-free mode where a feature needs other people or the
 * server (split & share, chat): what it does and the way in.
 */
export function AccountNeeded(props: {
  symbol: SFSymbol;
  title: string;
  body: string;
  points: string[];
}) {
  const c = useColors();
  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.flex, { backgroundColor: c.background }]}
    >
      <View style={styles.body}>
        <View style={[styles.badge, { backgroundColor: c.card }]}>
          <SymbolView name={props.symbol} size={46} tintColor={c.primary} />
        </View>
        <Text style={[styles.title, { color: c.foreground }]}>
          {props.title}
        </Text>
        <Text style={[styles.text, { color: c.muted }]}>{props.body}</Text>
        <View style={[styles.card, { backgroundColor: c.card }]}>
          {props.points.map((p) => (
            <View key={p} style={styles.point}>
              <SymbolView
                name="checkmark.circle.fill"
                size={18}
                tintColor={c.income}
              />
              <Text style={[styles.pointText, { color: c.foreground }]}>
                {p}
              </Text>
            </View>
          ))}
        </View>
        <NativeButton
          wide
          label="Create a free account"
          onPress={() => askForAccount(props.body)}
        />
        <NativeButton
          variant="plain"
          label="I already have one"
          onPress={() => askForAccount(props.body, "signin")}
          style={styles.link}
        />
        <Text style={[styles.foot, { color: c.muted }]}>
          What you've added on this {PHONE} comes along.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { flex: 1, justifyContent: "center", padding: 24, gap: 12 },
  badge: {
    width: 92,
    height: 92,
    borderRadius: 26,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 6,
  },
  title: { fontSize: 26, fontWeight: "700", textAlign: "center" },
  text: { fontSize: 16, lineHeight: 22, textAlign: "center" },
  card: { borderRadius: 16, padding: 16, gap: 12, marginVertical: 8 },
  point: { flexDirection: "row", alignItems: "center", gap: 10 },
  pointText: { fontSize: 15, flex: 1 },
  button: {
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
  },
  buttonText: { color: "#fff", fontSize: 17, fontWeight: "600" },
  link: { alignSelf: "center" },
  linkText: { fontSize: 15, fontWeight: "600" },
  foot: { fontSize: 13, textAlign: "center" },
});
