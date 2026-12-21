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

/**
 * A screen that opens with the zoom from a row (`zoomed()` in _layout) has
 * no title in its nav bar on iPhone: the zoom doesn't slide the bar, so its
 * title and the large title of the screen below cross-faded on top of each
 * other on the way back ("Books" over "Settings"). The page draws its title
 * instead (`PageTitle`), where the row's title flies to.
 *
 * Spread `scroll` on the screen's root list and add `padTop` to its content
 * style: padded by the header from the first frame (the automatic inset
 * only lands once the zoom has finished, and the page dropped). Android
 * keeps its header title and the automatic inset.
 */
export function usePageScroll(): {
  scroll: Pick<
    ScrollViewProps,
    "contentInsetAdjustmentBehavior" | "scrollIndicatorInsets"
  >;
  padTop: StyleProp<ViewStyle>;
} {
  const headerHeight = useHeaderHeight();
  // A long-press preview has no nav bar to clear.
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

/** The page's own large title (iPhone; nothing on Android, whose header
 * shows it). `morph` pairs it with the title of the row it opened from. */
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
  /** As wide as the text: the flyer moves this box. */
  hug: { alignSelf: "flex-start", maxWidth: "100%" },
  title: { fontSize: 34, fontWeight: "700", marginBottom: 4 },
});
