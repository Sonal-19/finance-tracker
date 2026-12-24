import { type Href, Link } from "expo-router";
import type { ReactElement } from "react";

export function ZoomLink(props: {
  href?: Href;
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
