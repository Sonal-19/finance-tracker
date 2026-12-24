import { Pressable, Text, View } from "react-native";

import { askForAccount } from "@/components/account-needed";
import { SymbolView } from "@/components/symbol";
import { PHONE } from "@/lib/platform";
import { pressedStyle, rippleClip } from "@/lib/press";

import { styles } from "./spending-hero.styles";
import type { HomeState } from "./use-home";

export function GuestBanner({
  guest,
  ripple,
  c,
}: Pick<HomeState, "guest" | "ripple" | "c">) {
  return (
    <>
      {guest ? (
        <Pressable
          android_ripple={ripple}
          onPress={() =>
            askForAccount("Back up your books and sync every device.")
          }
          style={({ pressed }) => [
            styles.nudge,
            { backgroundColor: c.card },
            rippleClip,
            pressedStyle(pressed, 0.7),
          ]}
        >
          <SymbolView name="iphone" size={20} tintColor={c.primary} />
          <View style={styles.flex}>
            <Text style={[styles.nudgeTitle, { color: c.foreground }]}>
              Saved on this {PHONE} only
            </Text>
            <Text style={[styles.nudgeText, { color: c.muted }]}>
              Create a free account to back up and sync
            </Text>
          </View>
          <SymbolView name="chevron.right" size={14} tintColor={c.muted} />
        </Pressable>
      ) : null}
    </>
  );
}
