import { cn } from "@/lib/utils";

import { Loupe } from "./crop-parts";
import type { CropEditorState } from "./use-crop-editor";

export function CropFrame({
  src,
  frame,
  ratio,
  onMove,
  setDrag,
  path,
  quad,
  onDown,
  drag,
  loupeAt,
}: Pick<
  CropEditorState,
  | "src"
  | "frame"
  | "ratio"
  | "onMove"
  | "setDrag"
  | "path"
  | "quad"
  | "onDown"
  | "drag"
  | "loupeAt"
>) {
  return (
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
  );
}
