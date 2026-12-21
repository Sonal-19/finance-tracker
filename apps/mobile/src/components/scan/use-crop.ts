import { boxesOnCrop, type Quad, unrotatePoints } from "$/lib/utils/crop";
import { useCallback } from "react";

import { haptic } from "@/lib/haptics";
import { cropReceipt, forgetReceiptImage } from "@/lib/receipt";
import { type Corners, type CropJob, useScanStore } from "@/lib/scan-store";
import { useLatest } from "@/lib/use-latest";

import { fit, type Rect } from "./geometry";

/** Where the crop editor had it when Done was tapped (screen points). */
export type CropView = { rect: Rect; corners: Corners };

const corners = (r: Rect): Corners => [
  [r.x, r.y],
  [r.x + r.w, r.y],
  [r.x + r.w, r.y + r.h],
  [r.x, r.y + r.h],
];
const onRect = (q: Quad, r: Rect): Corners =>
  q.map(([x, y]) => [r.x + x * r.w, r.y + y * r.h]);

let jobs = 0;

/**
 * Cropping on the scan screen. Crops always start from the photo as read
 * (`original`); the cropped photo is a new file under Documents/receipts
 * and replaces `image`, the scan's word boxes are moved onto it, and the
 * change plays as a `CropJob` (`crop-fx.tsx`). `area` is where the photo
 * sits on screen right now (it is fitted into it).
 */
export function useCrop(area: () => Rect, reduce: boolean) {
  const areaRef = useLatest(area);

  /** Plays a job; resolves when it is over (or skipped). */
  const play = (job: Omit<CropJob, "id" | "done">) =>
    new Promise<void>((resolve) => {
      useScanStore.getState().set({
        job: {
          ...job,
          id: ++jobs,
          done: () => {
            const s = useScanStore.getState();
            if (s.job && s.job.commit === job.commit)
              s.set({ job: null, hidePhoto: false });
            resolve();
          },
        },
      });
    });

  const apply = useCallback(
    async (
      next: { quad: Quad; turns: number },
      how: "auto" | "manual",
      view?: CropView,
    ) => {
      const s = useScanStore.getState();
      const { original, scan } = s;
      if (!original || !scan) return;
      let out: Awaited<ReturnType<typeof cropReceipt>>;
      try {
        out = await cropReceipt(original, next.quad, next.turns);
      } catch {
        if (how === "manual") {
          haptic("error");
          s.set({ cropFailed: true, editing: false });
        }
        return;
      }
      // A new scan started meanwhile: this crop is stale.
      if (useScanStore.getState().original !== original) {
        forgetReceiptImage(out.uri);
        return;
      }
      const before = useScanStore.getState().image;
      const commit = () => {
        useScanStore.getState().set({
          image: out,
          crop: { ...next, auto: how === "auto" },
          cropWords: boxesOnCrop(scan.words, next.quad, next.turns),
          cropFailed: false,
          editing: false,
          hidePhoto: !reduce,
        });
        if (before && before.uri !== original.uri)
          forgetReceiptImage(before.uri);
      };
      if (reduce) {
        commit();
        if (how === "manual") haptic("success");
        return;
      }
      const r0 = fit(original, areaRef.current());
      const r1 = fit(out, areaRef.current());
      await play({
        kind: how,
        layer: out,
        from: view ? view.corners : onRect(next.quad, r0),
        to: corners(r1),
        ghost: view
          ? { uri: original.uri, rect: view.rect, turns: next.turns, radius: 0 }
          : { uri: original.uri, rect: r0, turns: 0, radius: 17 },
        backdrop: !!view,
        commit,
      });
    },
    [reduce, areaRef],
  );

  /** Back to the photo as read: the crop sinks back into its place. */
  const undo = useCallback(async () => {
    const s = useScanStore.getState();
    const { original, crop, image } = s;
    if (!original || !crop || !image) return;
    haptic("light");
    const commit = () => {
      useScanStore.getState().set({
        image: original,
        crop: null,
        cropWords: null,
        hidePhoto: !reduce,
      });
      if (image.uri !== original.uri) forgetReceiptImage(image.uri);
    };
    if (reduce) return commit();
    const r1 = fit(image, areaRef.current());
    const r0 = fit(original, areaRef.current());
    await play({
      kind: "undo",
      layer: image,
      from: corners(r1),
      to: onRect(unrotatePoints(crop.quad, crop.turns), r0),
      ghost: { uri: original.uri, rect: r0, turns: 0, radius: 17 },
      backdrop: false,
      commit,
    });
  }, [reduce, areaRef]);

  return { apply, undo };
}
