import { Pressable, StyleSheet, Text, View } from "react-native";
import { askForAccount } from "@/components/account-needed";
import { PHONE } from "@/lib/platform";
import { useMe } from "@/lib/queries";
import { useIsGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";
import { SettingsCard } from "./row";

/** Who's signed in, or (no account) what an account adds and the way in. */
export function ProfileCard() {
  const c = useColors();
  const me = useMe();
  const guest = useIsGuest();
  if (!guest)
    return (
      <SettingsCard padded>
        <Text style={[styles.name, { color: c.foreground }]}>
          {me.data?.name ?? "…"}
        </Text>
        <Text style={{ color: c.muted }}>
          @{me.data?.username} · {me.data?.email}
        </Text>
      </SettingsCard>
    );
  return (
    <SettingsCard padded>
      <Text style={[styles.name, { color: c.foreground }]}>No account</Text>
      <Text style={{ color: c.muted, lineHeight: 20 }}>
        Everything is kept only on this {PHONE}. A free account backs it up,
        syncs it to your other devices and unlocks split & share, chat and
        receipt scanning.
      </Text>
      <View style={styles.buttons}>
        <Pressable
          onPress={() =>
            askForAccount("Back up your books and sync every device.")
          }
          style={[styles.button, { backgroundColor: c.primary }]}
        >
          <Text style={[styles.buttonText, { color: c.onPrimary }]}>
            Create account
          </Text>
        </Pressable>
        <Pressable
          onPress={() =>
            askForAccount(
              `Your entries on this ${PHONE} can move into it.`,
              "signin",
            )
          }
          style={[
            styles.button,
            { borderColor: c.border, borderWidth: StyleSheet.hairlineWidth },
          ]}
        >
          <Text style={[styles.buttonText, { color: c.foreground }]}>
            Sign in
          </Text>
        </Pressable>
      </View>
    </SettingsCard>
  );
}

const styles = StyleSheet.create({
  name: { fontSize: 18, fontWeight: "600" },
  buttons: { flexDirection: "row", gap: 10, marginTop: 10 },
  button: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  buttonText: { fontSize: 16, fontWeight: "600" },
});
