import { useIsPreview } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import {
  type ScrollViewProps,
  type StyleProp,
  StyleSheet,
  Text,
  type ViewStyle,
} from "react-native";

import { Morph } from "@/components/morph";
import { IOS } from "@/lib/platform";
import { useColors } from "@/lib/theme";

export function usePageScroll(): {
  scroll: Pick<
    ScrollViewProps,
    "contentInsetAdjustmentBehavior" | "scrollIndicatorInsets"
  >;
  padTop: StyleProp<ViewStyle>;
} {
  const headerHeight = useHeaderHeight();
  const top = useIsPreview() ? 0 : headerHeight;
  if (!IOS)
    return {
      scroll: { contentInsetAdjustmentBehavior: "automatic" },
      padTop: null,
    };
  return {
    scroll: {
      contentInsetAdjustmentBehavior: "never",
      scrollIndicatorInsets: { top },
    },
    padTop: { paddingTop: top + 4 },
  };
}

export function PageTitle(props: { title: string; morph: string }) {
  const c = useColors();
  if (!IOS) return null;
  return (
    <Morph id={props.morph} style={styles.hug}>
      <Text
        style={[styles.title, { color: c.foreground }]}
        numberOfLines={2}
        accessibilityRole="header"
      >
        {props.title}
      </Text>
    </Morph>
  );
}

const styles = StyleSheet.create({
  hug: { alignSelf: "flex-start", maxWidth: "100%" },
  title: { fontSize: 34, fontWeight: "700", marginBottom: 4 },
});
