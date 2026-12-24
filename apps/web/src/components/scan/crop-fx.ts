import type { Pt } from "./crop";
import {
  clamp,
  type Corners,
  el,
  glow,
  inOut,
  lerp,
  loaded,
  matrix3d,
  outBack,
  outCubic,
  type Spark,
} from "./crop-fx-math";

export { quadOnRect, rectCorners, reducedMotion } from "./crop-fx-math";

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

  corners: Corners;
  dimRect: DOMRect | null = null;
  dim = 0;
  traced = 0;
  outline = 0;
  dots = [0, 0, 0, 0];

  constructor(opts: {
    src: string;
    ratio: number;
    from: Corners;
    ghost?: { src: string; rect: DOMRect; radius?: number };
    backdrop?: boolean;
    z?: number;
    opacity?: number;
  }) {
    this.base = opts.opacity ?? 1;
    this.corners = opts.from.map((p) => [...p]) as Corners;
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

  private perimeter() {
    const c = this.corners;
    const lens = c.map((p, i) => {
      const q = c[(i + 1) % 4]!;
      return Math.hypot(q[0] - p[0], q[1] - p[1]);
    });
    return { lens, total: lens.reduce((a, b) => a + b, 0) };
  }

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

    if (this.outline > 0.001 && this.traced > 0) {
      const { total } = this.perimeter();
      const upto = total * this.traced;
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const pieces = 48;
      for (let pass = 0; pass < 2; pass++) {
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

  async trace(ms = 760) {
    this.outline = 1;
    const { lens, total } = this.perimeter();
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
    await this.tween(180, (t) => {
      this.outline = 1 + 0.35 * Math.sin(t * Math.PI);
    });
    this.outline = 1;
  }

  showOutline() {
    this.outline = 1;
    this.traced = 1;
    this.dim = 1;
    this.dots = [1, 1, 1, 1];
    this.layer.style.opacity = String(this.base);
    this.loop();
  }

  showLayer() {
    this.layer.style.opacity = String(this.base);
    this.place();
  }

  async flatten(to: Corners, ms = 760) {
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
    await this.tween(380, (t) => {
      const f = 1 - outCubic(t);
      this.dim = 0.8 * f;
      this.outline = f;
      this.dots = this.dots.map(() => f);
      this.layer.style.opacity = String(f * this.base);
    });
  }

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
