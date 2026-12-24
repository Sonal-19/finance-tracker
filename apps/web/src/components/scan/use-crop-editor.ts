import { useEffect, useMemo, useRef, useState } from "react";

import { pushBackHandler } from "@/lib/back-stack";

import {
  autoQuad,
  type CropWord,
  FULL,
  isConvex,
  loadImage,
  type Pt,
  type Quad,
  rotated,
  rotateQuad,
} from "./crop";

export type Crop = { quad: Quad; turns: number };

export type CropView = { corners: Quad; rect: DOMRect; src: string };

type Drag = { kind: "corner" | "edge"; i: number; start: Pt; quad: Quad };

export function useCropEditor({
  original,
  words,
  initial,
  onCancel,
  onApply,
}: {
  original: File;
  words: CropWord[];
  initial: Crop | null;
  onCancel: () => void;
  onApply: (crop: Crop, view?: CropView) => void;
}) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [turns, setTurns] = useState(initial?.turns ?? 0);
  const [quad, setQuad] = useState<Quad>(initial?.quad ?? FULL);
  const [src, setSrc] = useState<{ url: string; w: number; h: number } | null>(
    null,
  );
  const [drag, setDrag] = useState<Drag | null>(null);
  const [busy, setBusy] = useState(false);
  const frame = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    loadImage(original).then((i) => alive && setImg(i));
    return () => {
      alive = false;
    };
  }, [original]);

  useEffect(() => {
    if (!img) return;
    const canvas = rotated(img, turns);
    let url = "";
    let alive = true;
    canvas.toBlob(
      (b) => {
        if (!b || !alive) return;
        url = URL.createObjectURL(b);
        setSrc({ url, w: canvas.width, h: canvas.height });
      },
      "image/jpeg",
      0.9,
    );
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [img, turns]);

  const auto = useMemo(() => {
    if (!img) return null;
    return autoQuad(img, img.naturalWidth, img.naturalHeight, words);
  }, [img, words]);

  useEffect(() => {
    const release = pushBackHandler(onCancel);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onCancel();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      release();
      window.removeEventListener("keydown", onKey, true);
    };
  }, [onCancel]);

  const toPoint = (e: React.PointerEvent): Pt => {
    const r = frame.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };

  const onDown = (kind: Drag["kind"], i: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ kind, i, start: toPoint(e), quad });
  };

  const onMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const [px, py] = toPoint(e);
    const dx = px - drag.start[0];
    const dy = py - drag.start[1];
    const moved = drag.quad.map((p) => [...p] as Pt) as Quad;
    const shift = (k: number) => {
      const [x, y] = drag.quad[k]!;
      moved[k] = [
        Math.min(1, Math.max(0, x + dx)),
        Math.min(1, Math.max(0, y + dy)),
      ];
    };
    shift(drag.i);
    if (drag.kind === "edge") shift((drag.i + 1) % 4);
    if (isConvex(moved)) setQuad(moved);
  };

  const rotate = () => {
    setQuad((q) => rotateQuad(q, 1));
    setTurns((t) => (t + 1) % 4);
  };

  const apply = () => {
    setBusy(true);
    const rect = frame.current?.getBoundingClientRect();
    const view: CropView | undefined =
      rect && src
        ? {
            rect,
            src: src.url,
            corners: quad.map(([x, y]) => [
              rect.left + x * rect.width,
              rect.top + y * rect.height,
            ]) as Quad,
          }
        : undefined;
    requestAnimationFrame(() => onApply({ quad, turns }, view));
  };

  const loupeAt: Pt | null = drag
    ? drag.kind === "corner"
      ? quad[drag.i]!
      : [
          (quad[drag.i]![0] + quad[(drag.i + 1) % 4]![0]) / 2,
          (quad[drag.i]![1] + quad[(drag.i + 1) % 4]![1]) / 2,
        ]
    : null;
  const ratio = src ? src.w / src.h : 0.75;
  const path = quad.map(([x, y]) => `${x * 100},${y * 100}`).join(" L");
  return {
    img,
    turns,
    quad,
    setQuad,
    src,
    drag,
    setDrag,
    busy,
    frame,
    auto,
    onDown,
    onMove,
    rotate,
    apply,
    loupeAt,
    ratio,
    path,
  };
}

export type CropEditorState = ReturnType<typeof useCropEditor>;
