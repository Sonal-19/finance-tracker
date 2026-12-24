import type { Pt } from "./crop";

const LOUPE = 112;

const ZOOM = 3;

export function Tool({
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

export function Loupe({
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
      className="pointer-events-none fixed z-71 overflow-hidden rounded-full border-2 border-white shadow-2xl"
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
