import { type Href, Link } from "expo-router";
import type { ReactElement } from "react";

/**
 * Makes a Pressable open `href` with the iOS zoom transition: the screen
 * grows out of what was tapped and shrinks back into it (swipe or drag to
 * go back). A plain push on Android. Without `href`, the child as is.
 * Side effects go in `onPress` here; the child must not set its own (the
 * Link supplies it) and must
 * not take a style function: put layout on an inner view.
 */
export function ZoomLink(props: {
  href?: Href;
  /** Runs first, then the push (e.g. mark as read). */
  onPress?: () => void;
  children: ReactElement;
}) {
  if (!props.href) return props.children;
  return (
    <Link href={props.href} asChild onPress={props.onPress}>
      <Link.AppleZoom>{props.children}</Link.AppleZoom>
    </Link>
  );
}
