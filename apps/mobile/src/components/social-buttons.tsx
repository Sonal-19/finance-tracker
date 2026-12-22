import { requireNativeView } from "expo";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewProps,
} from "react-native";
import Svg, { Path } from "react-native-svg";

import { haptic } from "@/lib/haptics";
import { ANDROID, IOS } from "@/lib/platform";
import { pressedStyle, useRipple } from "@/lib/press";
import { PROVIDER_NAMES, type SocialProvider } from "@/lib/social";
import { useThemeMode } from "@/lib/theme";

import { FtSocial } from "../../modules/ft-native";

/** Apple's own button (modules/ft-native/ios/Social), iPhone only. */
const AppleButton =
  IOS && FtSocial
    ? requireNativeView<ViewProps & { dark: boolean; onTap: () => void }>(
        "FtSocial",
      )
    : null;

/** The providers' marks. Google's keeps its four brand colours. */
export function ProviderLogo(props: {
  provider: SocialProvider;
  size?: number;
  /** Apple's mark; Google's ignores it. */
  color: string;
}) {
  const size = props.size ?? 20;
  return props.provider === "apple" ? (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill={props.color}
        d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"
      />
    </Svg>
  ) : (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <Path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A12 12 0 0 0 12 24z"
      />
      <Path
        fill="#FBBC05"
        d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09z"
      />
      <Path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
      />
    </Svg>
  );
}

/** Fill, edge and text from Google's and Apple's button rules, not the
 * theme: the one place a button isn't `NativeButton`. */
const LOOK = {
  google: {
    light: { fill: "#ffffff", edge: "#747775", ink: "#1f1f1f" },
    dark: { fill: "#131314", edge: "#8e918f", ink: "#e3e3e3" },
  },
  apple: {
    light: { fill: "#000000", edge: "#000000", ink: "#ffffff" },
    dark: { fill: "#ffffff", edge: "#ffffff", ink: "#000000" },
  },
} as const;

const HEIGHT = ANDROID ? 48 : 50;

/** "Continue with Apple" / "Continue with Google", full width. */
export function SocialButton(props: {
  provider: SocialProvider;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
}) {
  const { provider, busy, disabled } = props;
  const dark = useThemeMode() !== "light";
  const look = LOOK[provider][dark ? "dark" : "light"];
  const ripple = useRipple({ color: `${look.ink}22` });
  const press = () => {
    if (busy || disabled) return;
    haptic("medium");
    props.onPress();
  };
  if (provider === "apple" && AppleButton && !busy)
    return (
      <AppleButton
        dark={dark}
        onTap={press}
        style={[styles.height, disabled && styles.off]}
      />
    );
  return (
    <View
      style={[
        styles.height,
        styles.shape,
        { backgroundColor: look.fill, borderColor: look.edge },
        disabled && styles.off,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Continue with ${PROVIDER_NAMES[provider]}`}
        accessibilityState={{ busy, disabled }}
        android_ripple={ripple}
        disabled={busy || disabled}
        onPress={press}
        style={({ pressed }) => [styles.press, pressedStyle(pressed)]}
      >
        {busy ? (
          <ActivityIndicator color={look.ink} />
        ) : (
          <>
            <ProviderLogo provider={provider} color={look.ink} />
            <Text style={[styles.text, { color: look.ink }]}>
              Continue with {PROVIDER_NAMES[provider]}
            </Text>
          </>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  height: { height: HEIGHT },
  shape: {
    borderRadius: HEIGHT / 2,
    borderWidth: 1,
    overflow: "hidden",
  },
  off: { opacity: 0.5 },
  press: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  text: { fontSize: ANDROID ? 16 : 19, fontWeight: "500" },
});
