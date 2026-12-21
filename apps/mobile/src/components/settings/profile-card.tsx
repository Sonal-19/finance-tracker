import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { askForAccount } from "@/components/account-needed";
import { MeAvatar } from "@/components/avatar";
import { NativeButton } from "@/components/native/button";
import { haptic } from "@/lib/haptics";
import { PHONE } from "@/lib/platform";
import { pressedStyle } from "@/lib/press";
import { useMe } from "@/lib/queries";
import { useIsGuest } from "@/lib/session";
import { useColors } from "@/lib/theme";

import { SettingsCard } from "./row";

/** The avatar (Home's flies into it); a tap picks another (`/avatar`). */
function AvatarButton() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Change avatar"
      hitSlop={6}
      onPress={() => {
        haptic("tap");
        router.push("/avatar");
      }}
      style={({ pressed }) => pressedStyle(pressed, 0.7)}
    >
      <MeAvatar size={60} morph />
    </Pressable>
  );
}

/** Who's signed in (with their avatar), or (no account) what an account
 * adds and the way in. */
export function ProfileCard() {
  const c = useColors();
  const me = useMe();
  const guest = useIsGuest();
  if (!guest)
    return (
      <SettingsCard padded>
        <View style={styles.me}>
          <AvatarButton />
          <View style={styles.flex}>
            <Text
              style={[styles.name, { color: c.foreground }]}
              numberOfLines={1}
            >
              {me.data?.name ?? "…"}
            </Text>
            <Text style={{ color: c.muted }} numberOfLines={1}>
              @{me.data?.username}
            </Text>
            <Text style={{ color: c.muted }} numberOfLines={1}>
              {me.data?.email}
            </Text>
          </View>
        </View>
      </SettingsCard>
    );
  return (
    <SettingsCard padded>
      <View style={styles.me}>
        <AvatarButton />
        <Text style={[styles.name, styles.flex, { color: c.foreground }]}>
          No account
        </Text>
      </View>
      <Text style={{ color: c.muted, lineHeight: 20 }}>
        Everything is kept only on this {PHONE}. A free account backs it up,
        syncs it to your other devices and unlocks split & share, chat and
        receipt scanning.
      </Text>
      <View style={styles.buttons}>
        <NativeButton
          label="Create account"
          size="regular"
          onPress={() =>
            askForAccount("Back up your books and sync every device.")
          }
        />
        <NativeButton
          label="Sign in"
          variant="glass"
          size="regular"
          onPress={() =>
            askForAccount(
              `Your entries on this ${PHONE} can move into it.`,
              "signin",
            )
          }
        />
      </View>
    </SettingsCard>
  );
}

const styles = StyleSheet.create({
  name: { fontSize: 18, fontWeight: "600" },
  me: { flexDirection: "row", alignItems: "center", gap: 14 },
  flex: { flex: 1, gap: 2 },
  buttons: { flexDirection: "row", gap: 10, marginTop: 10 },
  button: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  buttonText: { fontSize: 16, fontWeight: "600" },
});
