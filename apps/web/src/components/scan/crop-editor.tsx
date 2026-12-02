// The crop editor: drag the four corners (or an edge) onto the bill's edges,
// turn it, then the photo is flattened to that shape. Lazy-loaded the first
// time someone taps "Crop"; everything runs on the device.

import { Maximize, RotateCw, ScanLine, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { pushBackHandler } from "@/lib/back-stack";
import { cn } from "@/lib/utils";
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
/** Where the crop was on screen when Done was tapped, so the animation can
 * start from exactly what the editor showed. */
export type CropView = { corners: Quad; rect: DOMRect; src: string };

type Drag = { kind: "corner" | "edge"; i: number; start: Pt; quad: Quad };

const LOUPE = 112;
const ZOOM = 3;

export default function CropEditor({
  original,
  words,
  initial,
  onCancel,
  onApply,
}: {
  /** the uncropped photo, upright as scanned */
  original: File;
  /** the first scan's words, on `original` */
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

  // The photo as turned, for display (and the loupe).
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

  // Back / Esc close the editor only, not the scanner or sheet under it
  // (on window, capturing, so it runs before their document listeners).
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
    // A corner can't cross over: the shape stays a proper four-sided one.
    if (isConvex(moved)) setQuad(moved);
  };

  const rotate = () => {
    setQuad((q) => rotateQuad(q, 1));
    setTurns((t) => (t + 1) % 4);
  };

  const apply = () => {
    setBusy(true);
    // Let the button show "Cropping…" before the (synchronous) warp runs.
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Crop the photo"
      // pointer-events-auto: a modal sheet under it turns them off on <body>.
      className="pointer-events-auto fixed inset-0 z-[70] flex flex-col bg-neutral-950 text-white"
    >
      <header className="pt-safe flex items-center gap-2 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight">Crop the photo</p>
          <p className="truncate text-xs text-white/60">
            Drag the corners onto the bill's edges.
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={onCancel}
          aria-label="Close without cropping"
        >
          <X />
        </Button>
      </header>

      <div
        className="relative grid min-h-0 flex-1 place-items-center px-6 py-4"
        style={{ containerType: "size" }}
      >
        {src ? (
          <div
            ref={frame}
            className="relative touch-none select-none"
            style={{
              width: `min(100cqw, calc(100cqh * ${ratio}))`,
              aspectRatio: String(ratio),
            }}
            onPointerMove={onMove}
            onPointerUp={() => setDrag(null)}
            onPointerCancel={() => setDrag(null)}
          >
            <img
              src={src.url}
              alt="Your receipt"
              draggable={false}
              className="block size-full"
            />
            <svg
              aria-hidden
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 size-full"
            >
              <path
                d={`M0,0 H100 V100 H0 Z M${path} Z`}
                fillRule="evenodd"
                fill="rgb(0 0 0 / 0.55)"
              />
              <path
                d={`M${path} Z`}
                fill="none"
                stroke="white"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {quad.map(([x, y], i) => {
              const [nx, ny] = quad[(i + 1) % 4]!;
              return (
                <button
                  key={`e${i}`}
                  type="button"
                  aria-label={`Move ${["top", "right", "bottom", "left"][i]} edge`}
                  onPointerDown={onDown("edge", i)}
                  className="absolute grid size-10 -translate-x-1/2 -translate-y-1/2 cursor-move place-items-center"
                  style={{
                    left: `${((x + nx) / 2) * 100}%`,
                    top: `${((y + ny) / 2) * 100}%`,
                  }}
                >
                  <span
                    className={cn(
                      "rounded-full bg-white shadow",
                      i % 2 ? "h-6 w-1.5" : "h-1.5 w-6",
                    )}
                  />
                </button>
              );
            })}
            {quad.map(([x, y], i) => (
              <button
                key={`c${i}`}
                type="button"
                aria-label={`Move ${["top-left", "top-right", "bottom-right", "bottom-left"][i]} corner`}
                onPointerDown={onDown("corner", i)}
                className="absolute grid size-11 -translate-x-1/2 -translate-y-1/2 cursor-grab place-items-center"
                style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
              >
                <span
                  className={cn(
                    "size-5 rounded-full border-2 border-white bg-primary shadow-lg transition-transform",
                    drag?.kind === "corner" && drag.i === i && "scale-125",
                  )}
                />
              </button>
            ))}
            {loupeAt && (
              <Loupe
                url={src.url}
                at={loupeAt}
                frame={frame.current?.getBoundingClientRect() ?? null}
              />
            )}
          </div>
        ) : (
          <div className="size-10 animate-spin rounded-full border-2 border-white/20 border-t-white" />
        )}
      </div>

      <footer className="pb-safe">
        <div className="space-y-3 px-4 pt-1 pb-4">
          <div className="flex justify-center gap-2">
            <Tool
              onClick={() => auto && setQuad(rotateQuad(auto.quad, turns))}
              disabled={!auto}
              label="Auto"
            >
              <ScanLine />
            </Tool>
            <Tool onClick={() => setQuad(FULL)} label="Whole photo">
              <Maximize />
            </Tool>
            <Tool onClick={rotate} label="Rotate">
              <RotateCw />
            </Tool>
          </div>
          <div className="mx-auto flex max-w-md gap-2">
            <Button
              variant="outline"
              className="flex-1 border-white/20 bg-white/5 text-white hover:bg-white/10 hover:text-white"
              onClick={onCancel}
            >
              Cancel
            </Button>
            <Button className="flex-1" onClick={apply} disabled={!src || busy}>
              {busy ? "Cropping…" : "Done"}
            </Button>
          </div>
        </div>
      </footer>
    </div>
  );
}

function Tool({
  onClick,
  disabled,
  label,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-20 flex-col items-center gap-1 rounded-xl py-2 text-xs text-white/80 transition-colors hover:bg-white/10 disabled:opacity-40 [&_svg]:size-5"
    >
      {children}
      {label}
    </button>
  );
}

/** A magnified circle of what's under the finger, kept clear of it. */
function Loupe({
  url,
  at,
  frame,
}: {
  url: string;
  at: Pt;
  frame: DOMRect | null;
}) {
  if (!frame) return null;
  const left = at[0] < 0.5;
  const bw = frame.width * ZOOM;
  const bh = frame.height * ZOOM;
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed z-[71] overflow-hidden rounded-full border-2 border-white shadow-2xl"
      style={{
        width: LOUPE,
        height: LOUPE,
        top: 72,
        ...(left ? { right: 16 } : { left: 16 }),
        backgroundImage: `url(${url})`,
        backgroundSize: `${bw}px ${bh}px`,
        backgroundPosition: `${LOUPE / 2 - at[0] * bw}px ${LOUPE / 2 - at[1] * bh}px`,
        backgroundRepeat: "no-repeat",
        backgroundColor: "black",
      }}
    >
      <span className="absolute top-1/2 left-1/2 h-px w-5 -translate-x-1/2 bg-primary" />
      <span className="absolute top-1/2 left-1/2 h-5 w-px -translate-y-1/2 bg-primary" />
    </div>
  );
}
