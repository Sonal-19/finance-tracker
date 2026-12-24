import { type RefObject, useEffect } from "react";

import { loadCrop, type Original } from "./scan-animations";
import type { Crop } from "./use-crop-editor";

const AUTO_CROP_BELOW = 0.85;

export function useAutoCrop(
  reviewing: boolean,
  original: Original | null,
  runRef: RefObject<number>,
  autoTried: RefObject<boolean>,
  applyCrop: (next: Crop, how: "auto") => Promise<void>,
) {
  useEffect(() => {
    if (!reviewing || !original || autoTried.current) return;
    autoTried.current = true;
    const run = runRef.current;
    const idle =
      window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 200));
    idle(async () => {
      try {
        const { autoQuad, coverage, loadImage } = await loadCrop();
        const img = await loadImage(original.file);
        if (run !== runRef.current) return;
        const found = autoQuad(
          img,
          img.naturalWidth,
          img.naturalHeight,
          original.words,
        );
        if (found && coverage(found.quad) < AUTO_CROP_BELOW)
          await applyCrop({ quad: found.quad, turns: 0 }, "auto");
      } catch {
        // No auto-crop is fine: the photo stays as taken.
      }
    });
  }, [reviewing, original, runRef, autoTried, applyCrop]);
}
