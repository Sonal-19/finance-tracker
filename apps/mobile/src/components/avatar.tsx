import { onColor } from "$/lib/utils/theme";
import { Image } from "expo-image";
import { router, Stack } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";

import { Morph } from "@/components/morph";
import { type AvatarLook, useAvatar } from "@/lib/avatar";
import { haptic } from "@/lib/haptics";
import { EASE } from "@/lib/motion";
import { ANDROID } from "@/lib/platform";
import { pressedStyle } from "@/lib/press";
import { useMe } from "@/lib/queries";
import { useColors } from "@/lib/theme";

/** Morph id of the user's own avatar: Home's top left ↔ Settings' card. */
export const ME_AVATAR = "me-avatar";
/** The nav-bar avatar's size: a glass bar button's 44 pt circle, the same as the buttons on the right. */
const ME_BAR_SIZE = 44;

/** The face of someone with no name and no pick (a guest): the owl. */
export const DEFAULT_FACE = "🦉";

/**
 * One avatar circle: a photo, an emoji on its colour (the theme colour when
 * none was picked), or initials on `initialsBg` (the accent by default);
 * no initials (no name yet) draws the owl on the theme colour.
 */
export function FaceView(props: {
  look: AvatarLook;
  size: number;
  initialsBg?: string;
  initialsColor?: string;
}) {
  const c = useColors();
  const { look, size } = props;
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (look.kind === "photo")
    return (
      <Image
        source={look.source}
        style={box}
        contentFit="cover"
        transition={150}
        accessibilityIgnoresInvertColors
      />
    );
  if (look.kind === "emoji" || !look.initials.trim()) {
    const emoji = look.kind === "emoji" ? look.emoji : DEFAULT_FACE;
    const bg = look.kind === "emoji" ? look.bg : null;
    return (
      <View style={[box, styles.center, { backgroundColor: bg || c.primary }]}>
        <Text style={{ fontSize: size * 0.56 }} allowFontScaling={false}>
          {emoji}
        </Text>
      </View>
    );
  }
  const bg = props.initialsBg ?? c.primary;
  return (
    <View style={[box, styles.center, { backgroundColor: bg }]}>
      <Text
        allowFontScaling={false}
        style={{
          color: props.initialsColor ?? onColor(bg),
          fontSize: size * 0.4,
          fontWeight: "600",
        }}
      >
        {look.initials}
      </Text>
    </View>
  );
}

/**
 * The signed-in user's avatar (`useAvatar`). `morph` flies it between Home
 * and Settings with the zoom.
 */
export function MeAvatar(props: { size: number; morph?: boolean }) {
  const { look } = useAvatar();
  const face = <FaceView look={look} size={props.size} />;
  return props.morph ? (
    <Morph id={ME_AVATAR} style={styles.hug}>
      {face}
    </Morph>
  ) : (
    face
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  hug: { alignSelf: "flex-start" },
  bar: {
    width: ME_BAR_SIZE,
    height: ME_BAR_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  androidLeft: { marginLeft: 12, marginRight: 8 },
});

const openSettings = () => {
  haptic("tap");
  router.push("/settings");
};

function MeButton() {
  const me = useMe();
  return (
    <Pressable
      onPress={openSettings}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`${me.data?.name || "You"}. Settings`}
      style={({ pressed }) => pressedStyle(pressed, 0.7)}
    >
      <MeAvatar size={ME_BAR_SIZE} />
    </Pressable>
  );
}

/** Fades and grows in while `shown`; can't be tapped or read out before. */
function Reveal(props: { shown: boolean; children: ReactNode }) {
  const { shown } = props;
  const style = useAnimatedStyle(() => ({
    opacity: withTiming(shown ? 1 : 0, EASE),
    transform: [{ scale: withTiming(shown ? 1 : 0.6, EASE) }],
  }));
  return (
    <Animated.View
      style={style}
      pointerEvents={shown ? "auto" : "none"}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? "auto" : "no-hide-descendants"}
    >
      {props.children}
    </Animated.View>
  );
}

/**
 * The user's avatar at the top left of every tab: opens Settings. Home draws
 * its own in the page and passes `shown` once that one has scrolled away. iPhone: a view in the nav bar's left
 * toolbar; Android: the header's left slot (Compose toolbars take no
 * custom views). Render it as a direct child of the tab's screen.
 */
export function MeToolbar({ shown = true }: { shown?: boolean }) {
  if (ANDROID)
    return (
      <Stack.Screen
        options={{
          headerLeft: () => (
            <View style={styles.androidLeft}>
              <Reveal shown={shown}>
                <MeButton />
              </Reveal>
            </View>
          ),
        }}
      />
    );
  return (
    <Stack.Toolbar placement="left">
      <Stack.Toolbar.View hidesSharedBackground>
        <View style={styles.bar}>
          <Reveal shown={shown}>
            <MeButton />
          </Reveal>
        </View>
      </Stack.Toolbar.View>
    </Stack.Toolbar>
  );
}
