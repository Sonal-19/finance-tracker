// The crop animations, in the scanner's glow. Part of the lazy crop chunk.
//
// Auto-crop: the bill's outline is traced around the photo in the glow
// colours (a bright head shedding sparks, the outside dimming, each corner
// popping in as the head reaches it). Then the bill is lifted off the photo
// and flattened into its new frame: one GPU layer whose four corners are
// moved from where the bill sits on the photo to the new frame's corners,
// each a beat after the last, with a soft overshoot, its perspective
// recomputed every frame (a CSS matrix3d homography) so it really unbends
// rather than just scaling. A sheen runs across once it lands.
//
// Everything sits in one fixed, click-through layer above the scanner; the
// real photo underneath is swapped and hidden while the layer plays, so the
// hand-over at the end is pixel-identical.

import { type Pt, type Quad, squareToQuad } from "./crop";

/** Four points on screen (px), clockwise from top-left. */
export type Corners = [Pt, Pt, Pt, Pt];

/** Same five as scan-fx's glow; decorative only. */
const GLOW = ["#ff4fd8", "#a35cff", "#4d8dff", "#2de2e6", "#ffb547"].map(
  (h) => [
    Number.parseInt(h.slice(1, 3), 16),
    Number.parseInt(h.slice(3, 5), 16),
    Number.parseInt(h.slice(5, 7), 16),
  ],
);

function glow(phase: number, alpha = 1) {
  const p = ((phase % 1) + 1) % 1;
  const f = p * GLOW.length;
  const a = GLOW[Math.floor(f) % GLOW.length]!;
  const b = GLOW[(Math.floor(f) + 1) % GLOW.length]!;
  const k = f - Math.floor(f);
  const c = (i: number) => Math.round(a[i]! + (b[i]! - a[i]!) * k);
  return `rgba(${c(0)},${c(1)},${c(2)},${alpha})`;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const inOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const outCubic = (t: number) => 1 - (1 - t) ** 3;
/** Ease-out with a soft overshoot (`c` = how much). */
const outBack = (t: number, c = 1.70158) =>
  1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;

export const reducedMotion = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

export const rectCorners = (r: DOMRect): Corners => [
  [r.left, r.top],
  [r.right, r.top],
  [r.right, r.bottom],
  [r.left, r.bottom],
];

/** A normalised quad placed on an on-screen rect. */
export const quadOnRect = (q: Quad, r: DOMRect): Corners =>
  q.map(([x, y]) => [r.left + x * r.width, r.top + y * r.height]) as Corners;

/** CSS transform drawing a w×h box (origin top-left) onto four points. */
function matrix3d(w: number, h: number, c: Corners) {
  const { a, b, c: tx, d, e, f: ty, g, h: hh } = squareToQuad(c);
  const m = [
    a / w,
    d / w,
    0,
    g / w,
    b / h,
    e / h,
    0,
    hh / h,
    0,
    0,
    1,
    0,
    tx,
    ty,
    0,
    1,
  ];
  return `matrix3d(${m.map((v) => (Math.abs(v) < 1e-12 ? 0 : v)).join(",")})`;
}

type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  hue: number;
};

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  style: Partial<CSSStyleDeclaration>,
) => {
  const n = document.createElement(tag);
  Object.assign(n.style, style);
  return n;
};

const loaded = (img: HTMLImageElement) =>
  img.decode().catch(
    () =>
      new Promise<void>((r) => {
        img.onload = () => r();
        img.onerror = () => r();
      }),
  );

export class CropFx {
  private root: HTMLDivElement;
  private backdrop: HTMLDivElement | null = null;
  private ghost: HTMLImageElement | null = null;
  private layer: HTMLDivElement;
  private layerImg: HTMLImageElement;
  private sheen: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private dpr = Math.min(2, window.devicePixelRatio || 1);
  private w: number;
  private h: number;
  private raf = 0;
  private last = 0;
  private t0 = performance.now();
  private sparks: Spark[] = [];
  private tweens = new Set<(now: number) => boolean>();
  private gone = false;
  private base = 1;

  /** Where the layer (and the outline) currently are. */
  corners: Corners;
  /** Area dimmed outside the outline (the photo being cropped). */
  dimRect: DOMRect | null = null;
  dim = 0;
  /** Outline: how much of it is drawn (0–1, from top-left clockwise), alpha. */
  traced = 0;
  outline = 0;
  /** Corner dots' scale. */
  dots = [0, 0, 0, 0];

  constructor(opts: {
    /** the image the layer shows (the cropped photo) */
    src: string;
    /** its width / height */
    ratio: number;
    from: Corners;
    /** the photo being cropped, kept on screen while the real one swaps */
    ghost?: { src: string; rect: DOMRect; radius?: number };
    /** a full-screen dark backdrop to fade out (leaving the editor) */
    backdrop?: boolean;
    /** above the crop editor (z-70) or just above the scanner */
    z?: number;
    /** how see-through the real photo is drawn, to match it */
    opacity?: number;
  }) {
    this.base = opts.opacity ?? 1;
    this.corners = opts.from.map((p) => [...p]) as Corners;
    // The layer's own size: enough pixels to stay sharp when it lands.
    this.w = 1000;
    this.h = Math.round(1000 / opts.ratio);

    this.root = el("div", {
      position: "fixed",
      inset: "0",
      zIndex: String(opts.z ?? 66),
      pointerEvents: "none",
      overflow: "hidden",
      contain: "strict",
    });
    this.root.setAttribute("aria-hidden", "true");
    if (opts.backdrop) {
      this.backdrop = el("div", {
        position: "absolute",
        inset: "0",
        background: "rgb(10 10 10)",
      });
      this.root.append(this.backdrop);
    }
    if (opts.ghost) {
      const r = opts.ghost.rect;
      this.ghost = el("img", {
        position: "absolute",
        left: `${r.left}px`,
        top: `${r.top}px`,
        width: `${r.width}px`,
        height: `${r.height}px`,
        borderRadius: `${opts.ghost.radius ?? 13}px`,
        objectFit: "fill",
      });
      this.ghost.src = opts.ghost.src;
      this.ghost.style.opacity = String(this.base);
      this.dimRect = r;
      this.root.append(this.ghost);
    }

    this.layer = el("div", {
      position: "absolute",
      left: "0",
      top: "0",
      width: `${this.w}px`,
      height: `${this.h}px`,
      transformOrigin: "0 0",
      willChange: "transform, opacity",
      opacity: "0",
      overflow: "hidden",
      backfaceVisibility: "hidden",
    });
    this.layerImg = el("img", {
      display: "block",
      width: "100%",
      height: "100%",
    });
    this.layerImg.src = opts.src;
    this.sheen = el("div", {
      position: "absolute",
      inset: "0 auto 0 0",
      width: "45%",
      opacity: "0",
      background:
        "linear-gradient(100deg, transparent 0%, rgba(255,255,255,0.0) 20%, rgba(255,255,255,0.55) 50%, rgba(255,255,255,0) 80%, transparent 100%)",
      mixBlendMode: "soft-light",
    });
    this.layer.append(this.layerImg, this.sheen);
    this.root.append(this.layer);

    this.canvas = el("canvas", {
      position: "absolute",
      inset: "0",
      width: "100%",
      height: "100%",
    });
    this.root.append(this.canvas);
    this.ctx = this.canvas.getContext("2d")!;
    document.body.append(this.root);
    this.resize();
    this.place();
  }

  /** Resolves once both images can be painted (no blank frame). */
  async ready() {
    await Promise.all([
      loaded(this.layerImg),
      this.ghost ? loaded(this.ghost) : Promise.resolve(),
    ]);
  }

  private resize() {
    this.canvas.width = Math.round(innerWidth * this.dpr);
    this.canvas.height = Math.round(innerHeight * this.dpr);
  }

  private place() {
    this.layer.style.transform = matrix3d(this.w, this.h, this.corners);
  }

  /** Runs `fn(t)` for `ms`, t going 0 → 1. */
  private tween(ms: number, fn: (t: number) => void, delay = 0) {
    return new Promise<void>((done) => {
      const start = performance.now() + delay;
      this.tweens.add((now) => {
        if (now < start) return true;
        const t = clamp((now - start) / ms);
        fn(t);
        if (t >= 1) done();
        return t < 1;
      });
      this.loop();
    });
  }

  private loop() {
    if (this.raf || this.gone) return;
    const step = (now: number) => {
      this.raf = 0;
      if (this.gone) return;
      const dt = this.last ? Math.min(50, now - this.last) : 16;
      this.last = now;
      for (const tw of [...this.tweens]) if (!tw(now)) this.tweens.delete(tw);
      this.place();
      this.draw(now, dt);
      if (this.tweens.size || this.sparks.length)
        this.raf = requestAnimationFrame(step);
      else this.last = 0;
    };
    this.raf = requestAnimationFrame(step);
  }

  private spark(x: number, y: number, n: number, speed = 0.12) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random());
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 0.02,
        life: 0,
        max: 380 + Math.random() * 420,
        size: 0.8 + Math.random() * 1.8,
        hue: Math.random(),
      });
    }
  }

  /** The perimeter as a list of points, and its length. */
  private perimeter() {
    const c = this.corners;
    const lens = c.map((p, i) => {
      const q = c[(i + 1) % 4]!;
      return Math.hypot(q[0] - p[0], q[1] - p[1]);
    });
    return { lens, total: lens.reduce((a, b) => a + b, 0) };
  }

  /** The point `d` px along the perimeter from the top-left corner. */
  private along(d: number): Pt {
    const { lens } = this.perimeter();
    let rest = d;
    for (let i = 0; i < 4; i++) {
      if (rest <= lens[i]! || i === 3) {
        const p = this.corners[i]!;
        const q = this.corners[(i + 1) % 4]!;
        const k = lens[i] ? clamp(rest / lens[i]!) : 0;
        return [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];
      }
      rest -= lens[i]!;
    }
    return this.corners[0]!;
  }

  private draw(now: number, dt: number) {
    const ctx = this.ctx;
    const dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const c = this.corners;
    const time = (now - this.t0) / 1000;

    // Dim everything on the photo outside the outline.
    if (this.dimRect && this.dim > 0.001) {
      const r = this.dimRect;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(r.left, r.top, r.width, r.height, 13);
      ctx.clip();
      ctx.beginPath();
      ctx.rect(r.left, r.top, r.width, r.height);
      ctx.moveTo(c[0][0], c[0][1]);
      for (let i = 1; i < 4; i++) ctx.lineTo(c[i]![0], c[i]![1]);
      ctx.closePath();
      ctx.fillStyle = `rgba(6,6,12,${0.62 * this.dim})`;
      ctx.fill("evenodd");
      ctx.restore();
    }

    // The outline, drawn piece by piece so its colour flows around it.
    if (this.outline > 0.001 && this.traced > 0) {
      const { total } = this.perimeter();
      const upto = total * this.traced;
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const pieces = 48;
      for (let pass = 0; pass < 2; pass++) {
        // pass 0: wide soft glow; pass 1: the crisp line
        ctx.lineWidth = pass ? 2.25 : 7;
        ctx.globalAlpha = this.outline * (pass ? 1 : 0.35);
        ctx.shadowBlur = pass ? 10 : 0;
        let prev = this.along(0);
        for (let k = 1; k <= pieces; k++) {
          const d = (upto * k) / pieces;
          const p = this.along(d);
          ctx.strokeStyle = glow(d / total - time * 0.35);
          ctx.shadowColor = ctx.strokeStyle;
          ctx.beginPath();
          ctx.moveTo(prev[0], prev[1]);
          ctx.lineTo(p[0], p[1]);
          ctx.stroke();
          prev = p;
        }
      }
      // The bright head while tracing.
      if (this.traced < 1) {
        const [hx, hy] = this.along(upto);
        const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, 16);
        g.addColorStop(0, `rgba(255,255,255,${0.95 * this.outline})`);
        g.addColorStop(
          0.35,
          glow(this.traced - time * 0.35, 0.6 * this.outline),
        );
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.globalAlpha = 1;
        ctx.shadowBlur = 0;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(hx, hy, 16, 0, Math.PI * 2);
        ctx.fill();
        if (Math.random() < dt / 22) this.spark(hx, hy, 1, 0.08);
      }
      ctx.restore();
    }

    // Corner dots.
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const s = this.dots[i]!;
      if (s <= 0.01) continue;
      const [x, y] = c[i]!;
      ctx.globalAlpha = clamp(s) * Math.max(this.outline, 0);
      ctx.shadowBlur = 14;
      ctx.shadowColor = glow(i / 4 - time * 0.35);
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(x, y, 5.5 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2;
      ctx.strokeStyle = glow(i / 4 - time * 0.35);
      ctx.stroke();
    }
    ctx.restore();

    // Sparks.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    this.sparks = this.sparks.filter((p) => {
      p.life += dt;
      if (p.life >= p.max) return false;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.985;
      p.vy = p.vy * 0.985 + 0.00012 * dt;
      const k = 1 - p.life / p.max;
      ctx.fillStyle = glow(p.hue, k * 0.9);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + k), 0, Math.PI * 2);
      ctx.fill();
      return true;
    });
    ctx.restore();
  }

  /** Draws the outline round the bill: dim, trace, corner pops. */
  async trace(ms = 760) {
    this.outline = 1;
    const { lens, total } = this.perimeter();
    // When the head reaches each corner (0 at the start).
    const at = [
      0,
      lens[0]!,
      lens[0]! + lens[1]!,
      lens[0]! + lens[1]! + lens[2]!,
    ].map((d) => d / total);
    const popped = [false, false, false, false];
    void this.tween(420, (t) => {
      this.dim = outCubic(t);
    });
    await this.tween(ms, (t) => {
      this.traced = inOut(t);
      for (let i = 0; i < 4; i++)
        if (!popped[i] && this.traced >= at[i]!) {
          popped[i] = true;
          const [x, y] = this.corners[i]!;
          this.spark(x, y, 9, 0.16);
          void this.tween(420, (u) => {
            this.dots[i] = outBack(u, 2.6);
          });
        }
    });
    this.traced = 1;
    // A breath: the finished outline pulses once.
    await this.tween(180, (t) => {
      this.outline = 1 + 0.35 * Math.sin(t * Math.PI);
    });
    this.outline = 1;
  }

  /** The finished outline, already drawn (when a crop starts in the editor). */
  showOutline() {
    this.outline = 1;
    this.traced = 1;
    this.dim = 1;
    this.dots = [1, 1, 1, 1];
    this.layer.style.opacity = String(this.base);
    this.loop();
  }

  /** The layer on screen, nothing else (the start of an undo). */
  showLayer() {
    this.layer.style.opacity = String(this.base);
    this.place();
  }

  /**
   * Flattens the bill into `to`: each corner travels on its own beat with a
   * soft overshoot while the photo around it, the outline and any backdrop
   * fade away.
   */
  async flatten(to: Corners, ms = 760) {
    // The layer shows exactly what the photo shows inside the outline, so
    // making it visible now is seamless.
    this.layer.style.opacity = String(this.base);
    const from = this.corners.map((p) => [...p]) as Corners;
    const stagger = 45;
    const each = ms - stagger * 3;
    const fade = (t: number) => 1 - outCubic(clamp(t / 0.55));
    await this.tween(ms, (t) => {
      const now = t * ms;
      for (let i = 0; i < 4; i++) {
        const k = outBack(clamp((now - i * stagger) / each), 1.05);
        this.corners[i] = [
          lerp(from[i]![0], to[i]![0], k),
          lerp(from[i]![1], to[i]![1], k),
        ];
      }
      const f = fade(t);
      this.dim = f;
      this.outline = f;
      if (this.ghost) this.ghost.style.opacity = String(f * this.base);
      if (this.backdrop) this.backdrop.style.opacity = String(f);
    });
    this.corners = to.map((p) => [...p]) as Corners;
  }

  /** The reverse: the crop sinks back into its place on the photo. */
  async unflatten(to: Corners, dimRect: DOMRect, ms = 680) {
    this.layer.style.opacity = String(this.base);
    this.dimRect = dimRect;
    this.traced = 1;
    const from = this.corners.map((p) => [...p]) as Corners;
    const stagger = 35;
    const each = ms - stagger * 3;
    await this.tween(ms, (t) => {
      const now = t * ms;
      for (let i = 0; i < 4; i++) {
        const k = outBack(clamp((now - i * stagger) / each), 0.8);
        this.corners[i] = [
          lerp(from[i]![0], to[i]![0], k),
          lerp(from[i]![1], to[i]![1], k),
        ];
      }
      const up = outCubic(clamp(t / 0.6));
      this.dim = up * 0.8;
      this.outline = up;
      this.dots = this.dots.map(() => up);
    });
    this.corners = to.map((p) => [...p]) as Corners;
    // Then the outline lets go of the photo.
    await this.tween(380, (t) => {
      const f = 1 - outCubic(t);
      this.dim = 0.8 * f;
      this.outline = f;
      this.dots = this.dots.map(() => f);
      this.layer.style.opacity = String(f * this.base);
    });
  }

  /** A sheen across the landed photo, then the layer melts into the real one. */
  async finish(sheen = true) {
    if (sheen) {
      await this.tween(560, (t) => {
        const k = inOut(t);
        this.sheen.style.opacity = String(Math.sin(t * Math.PI));
        this.sheen.style.transform = `translateX(${lerp(-110, 240, k)}%)`;
      });
    }
    await this.tween(160, (t) => {
      this.layer.style.opacity = String((1 - t) * this.base);
    });
    this.destroy();
  }

  destroy() {
    if (this.gone) return;
    this.gone = true;
    cancelAnimationFrame(this.raf);
    this.root.remove();
  }
}
