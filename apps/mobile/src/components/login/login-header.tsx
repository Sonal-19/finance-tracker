import { Image } from "expo-image";
import { Text, View } from "react-native";

import { PROVIDER_NAMES } from "@/lib/social";

import { styles } from "./styles";
import type { LoginState } from "./use-login";

const OWL = require("@/assets/images/splash-icon.png");

export function LoginHeader({
  c,
  linking,
  mode,
  p,
}: Pick<LoginState, "c" | "linking" | "mode" | "p">) {
  return (
    <View style={styles.header}>
      <View style={[styles.mark, { backgroundColor: c.hero }]}>
        <Image source={OWL} style={styles.owl} contentFit="contain" />
      </View>
      <Text style={[styles.title, { color: c.foreground }]}>
        {linking
          ? "You already have an account"
          : mode === "signin"
            ? "Welcome back"
            : "Create your account"}
      </Text>
      <Text style={[styles.subtitle, { color: c.muted }]}>
        {linking
          ? `${linking.email} has a SpentOwl account. Sign in to it once and ${PROVIDER_NAMES[linking.provider]} is linked for next time.`
          : (p.reason ??
            (mode === "signin"
              ? "Sign in to sync your books across devices."
              : "Free. Backs up your books and unlocks split & share, chat and receipt scanning."))}
      </Text>
    </View>
  );
}
