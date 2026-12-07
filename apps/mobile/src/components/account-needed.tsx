import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { type SFSymbol, SymbolView } from "@/components/symbol";
import { haptic } from "@/lib/haptics";
import { PHONE } from "@/lib/platform";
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
 * Opens the receipt scanner, or for someone without an account the same
 * sign-up sheet as the other account-only features.
 */
export function openScan(
  params?: { source?: "camera" | "photos" },
  how: "push" | "replace" = "push",
) {
  if (isGuest()) return askForAccount(SCAN_REASON);
  const href = { pathname: "/scan" as const, params: params ?? {} };
  if (how === "replace") router.replace(href);
  else router.push(href);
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
        <Pressable
          onPress={() => askForAccount(props.body)}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: c.primary, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Text style={[styles.buttonText, { color: c.onPrimary }]}>
            Create a free account
          </Text>
        </Pressable>
        <Pressable
          onPress={() => askForAccount(props.body, "signin")}
          style={styles.link}
        >
          <Text style={[styles.linkText, { color: c.primary }]}>
            I already have one
          </Text>
        </Pressable>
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
  link: { alignItems: "center", paddingVertical: 6 },
  linkText: { fontSize: 15, fontWeight: "600" },
  foot: { fontSize: 13, textAlign: "center" },
});
