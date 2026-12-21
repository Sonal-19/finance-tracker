import type { RefObject } from "react";
import { flushSync } from "react-dom";

import type { ReceiptScan } from "@/hooks/use-receipt-scan";

import type { Crop, CropView } from "./crop-editor";
import type { CropFx } from "./crop-fx";
import { prefersReducedMotion, type ScanFx } from "./scan-fx";
import { photoOpacity } from "./scan-image";

/*
 * The scanner's canvas choreography: an auto/manual crop flattening into
 * its frame, undoing it, and swinging a sideways photo upright. Plain
 * functions over the scanner's refs and setters (see useScanner), loaded
 * with the scanner; the crop code itself still loads on demand.
 */

export const loadCrop = () => import("./crop");
export const loadCropFx = () => import("./crop-fx");

export type Original = {
  file: File;
  ratio: number;
  words: ReceiptScan["words"];
};
export type AppliedCrop = Crop & { auto: boolean };

/** What the animations need from the scanner. Refs and setters only, so it
 * is stable across renders. */
export type ScanCtx = {
  runRef: RefObject<number>;
  imgRef: RefObject<HTMLImageElement | null>;
  frameRef: RefObject<HTMLDivElement | null>;
  fxRef: RefObject<ScanFx | null>;
  swapPhoto: (next: File, nextRatio: number) => void;
  setFile: (f: File) => void;
  setRatio: (r: number) => void;
  setPhoto: (f: (p: string | null) => string | null) => void;
  setCrop: (c: AppliedCrop | null) => void;
  setCropError: (v: boolean) => void;
  setCropping: (v: boolean) => void;
  setCropAnimating: (v: boolean) => void;
  setTurning: (v: boolean) => void;
  setTurned: (v: boolean) => void;
};

/**
 * Applies a crop to the original, animated: an auto-crop traces the bill's
 * outline on the photo first; a crop from the editor starts from the
 * editor's own view. Either way the bill then flattens into its new frame.
 */
export async function applyCrop(
  c: ScanCtx,
  original: Original,
  next: Crop,
  how: "auto" | "manual",
  view?: CropView,
) {
  const run = c.runRef.current;
  const closeEditor = () => how === "manual" && c.setCropping(false);
  let fx: CropFx | null = null;
  let layerUrl = "";
  try {
    const [{ cropFile }, fxMod] = await Promise.all([loadCrop(), loadCropFx()]);
    const out = await cropFile(original.file, next.quad, next.turns);
    if (run !== c.runRef.current) return;
    const commit = () =>
      flushSync(() => {
        c.swapPhoto(out.file, out.ratio);
        c.setCrop({ ...next, auto: how === "auto" });
        c.setCropError(false);
        closeEditor();
      });
    const img = c.imgRef.current;
    if (fxMod.reducedMotion() || !img) return commit();

    layerUrl = URL.createObjectURL(out.file);
    const opacity = photoOpacity(img);
    if (view) {
      fx = new fxMod.CropFx({
        src: layerUrl,
        ratio: out.ratio,
        from: view.corners,
        ghost: { src: view.src, rect: view.rect, radius: 0 },
        backdrop: true,
        opacity,
        z: 75,
      });
      await fx.ready();
      fx.showOutline();
    } else {
      const r0 = img.getBoundingClientRect();
      fx = new fxMod.CropFx({
        src: layerUrl,
        ratio: out.ratio,
        from: fxMod.quadOnRect(next.quad, r0),
        ghost: { src: img.currentSrc, rect: r0 },
        opacity,
      });
      await fx.ready();
      c.setCropAnimating(true);
      await fx.trace();
    }
    if (run !== c.runRef.current) return;
    c.setCropAnimating(true);
    img.style.opacity = "0";
    commit();
    const landed = c.imgRef.current;
    if (!landed) return;
    await landed.decode().catch(() => {});
    await fx.flatten(fxMod.rectCorners(landed.getBoundingClientRect()));
    landed.style.opacity = "";
    c.setCropAnimating(false);
    await fx.finish();
  } catch {
    if (how === "manual") {
      c.setCropError(true);
      closeEditor();
    }
  } finally {
    fx?.destroy();
    if (layerUrl) URL.revokeObjectURL(layerUrl);
    if (c.imgRef.current) c.imgRef.current.style.opacity = "";
    c.setCropAnimating(false);
  }
}

/** Back to the photo as taken: the crop sinks back into its place on it. */
export async function undoCrop(
  c: ScanCtx,
  original: Original,
  crop: AppliedCrop,
) {
  const commit = () =>
    flushSync(() => {
      c.swapPhoto(original.file, original.ratio);
      c.setCrop(null);
    });
  const img = c.imgRef.current;
  let fx: CropFx | null = null;
  try {
    const fxMod = await loadCropFx();
    const { unrotatePoints } = await loadCrop();
    if (fxMod.reducedMotion() || !img) return commit();
    const r1 = img.getBoundingClientRect();
    fx = new fxMod.CropFx({
      src: img.currentSrc,
      ratio: r1.width / r1.height,
      from: fxMod.rectCorners(r1),
      opacity: photoOpacity(img),
    });
    await fx.ready();
    c.setCropAnimating(true);
    fx.showLayer();
    commit();
    const back = c.imgRef.current;
    if (!back) return;
    await back.decode().catch(() => {});
    const r0 = back.getBoundingClientRect();
    await fx.unflatten(
      fxMod.quadOnRect(unrotatePoints(crop.quad, crop.turns), r0),
      r0,
    );
  } catch {
    commit();
  } finally {
    fx?.destroy();
    c.setCropAnimating(false);
  }
}

/**
 * Turns the photo upright when the OCR found it sideways or upside down
 * (its boxes are already upright). The frame swings round, growing or
 * shrinking to its new shape as it goes, then the upright photo takes its
 * place in the same frame, so the hand-over can't be seen.
 */
export async function turnUpright(
  c: ScanCtx,
  src: File,
  turns: number,
  run: number,
) {
  const { loadImage, rotated } = await loadCrop();
  const canvas = rotated(await loadImage(src), turns);
  const blob = await new Promise<Blob | null>((r) =>
    canvas.toBlob(r, "image/jpeg", 0.92),
  );
  if (!blob) throw new Error("encode");
  const file = new File([blob], src.name, { type: "image/jpeg" });
  const nextRatio = canvas.width / canvas.height;
  const url = URL.createObjectURL(file);
  const pre = new Image();
  pre.src = url;
  await pre.decode().catch(() => {});
  if (run !== c.runRef.current) {
    URL.revokeObjectURL(url);
    return null;
  }

  const frame = c.frameRef.current;
  const box = frame?.parentElement;
  let swing: Animation | null = null;
  if (frame && box && !prefersReducedMotion()) {
    c.fxRef.current?.stop();
    c.setTurning(true);
    const w1 = Math.min(box.clientWidth, box.clientHeight * nextRatio);
    const h1 = w1 / nextRatio;
    // After a quarter turn the old frame's height is its width on screen.
    const s =
      turns % 2 ? Math.min(w1 / frame.offsetHeight, h1 / frame.offsetWidth) : 1;
    const deg = turns === 3 ? -90 : turns * 90;
    swing = frame.animate(
      [
        { transform: "rotate(0deg) scale(1)" },
        {
          transform: `rotate(${deg * 0.5}deg) scale(${(1 + s) / 2 - 0.04})`,
          offset: 0.5,
        },
        { transform: `rotate(${deg}deg) scale(${s})` },
      ],
      {
        duration: turns === 2 ? 820 : 700,
        easing: "cubic-bezier(0.34, 1.25, 0.45, 1)",
        fill: "forwards",
      },
    );
    await swing.finished.catch(() => {});
  }
  if (run !== c.runRef.current) {
    URL.revokeObjectURL(url);
    swing?.cancel();
    return null;
  }
  flushSync(() => {
    c.setFile(file);
    c.setRatio(nextRatio);
    c.setPhoto((p) => {
      if (p) URL.revokeObjectURL(p);
      return url;
    });
    c.setTurned(true);
    c.setTurning(false);
  });
  swing?.cancel();
  return { file, ratio: nextRatio };
}
