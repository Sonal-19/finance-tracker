import type { ComponentRef, RefObject } from "react";
import { findNodeHandle, type View } from "react-native";

import { FtSnapshot } from "../../modules/ft-native";

/** The view as a JPEG in the cache (its file URI). The share cards have no transparency, so JPEG is ~5× smaller than PNG. */
export async function snapshot(
  view: RefObject<ComponentRef<typeof View> | null>,
  quality = 0.92,
) {
  const tag = view.current ? findNodeHandle(view.current) : null;
  if (tag == null || !FtSnapshot) throw new Error("Nothing to capture");
  return FtSnapshot.capture(tag, quality);
}
