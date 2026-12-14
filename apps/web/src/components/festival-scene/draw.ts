/** Drawing for the festival shows (engine.ts): the sky, the banner and each
 * kind of particle. The iPhone (FestivalKit.swift) and Android
 * (FestivalKit.kt) draw the same shapes. */

export type Kind =
  | "streak"
  | "spark"
  | "confetti"
  | "rocket"
  | "glitter"
  | "puff"
  | "star"
  | "diya"
  | "moon"
  | "fountain";

export type Particle = {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds lived; negative while waiting to start. */
  age: number;
  ttl: number;
  size: number;
  color: string;
  rot: number;
  vr: number;
  /** Velocity kept per second (0..1); 1 = no drag. */
  drag: number;
  gravity: number;
  /** Rockets: the shell's colours (burst where they end, `big` its size);
   * fountains: the colours of the sparks they throw. */
  colors?: string[];
  big?: number;
};

export type Banner = {
  small: string;
  big: string;
  smallColor: string;
  /** The big line's gradient: top to bottom, or left to right if `across`. */
  fill: string[];
  across?: boolean;
  glow: string;
};

/** When the banner pops in and starts to fade, in seconds from the start. */
export const BANNER_IN = 1.1;
export const BANNER_OUT = 5.6;
const FONT = 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif';

export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T>(list: readonly T[]): T =>
  list[Math.floor(Math.random() * list.length)] as T;
export const ramp = (t: number, a: number, b: number) =>
  Math.min(1, Math.max(0, (t - a) / (b - a)));

export function drawSky(
  g: CanvasRenderingContext2D,
  width: number,
  height: number,
  colors: [string, string],
  alpha: number,
) {
  if (alpha <= 0) return;
  const sky = g.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, colors[0]);
  sky.addColorStop(1, colors[1]);
  g.globalAlpha = alpha;
  g.fillStyle = sky;
  g.fillRect(0, 0, width, height);
}

export function drawBanner(
  g: CanvasRenderingContext2D,
  width: number,
  height: number,
  b: Banner,
  t: number,
  fade: number,
) {
  if (t < BANNER_IN) return;
  const local = t - BANNER_IN;
  const pop =
    local < 0.35
      ? 1.15 * Math.sin((local / 0.35) * (Math.PI / 2))
      : 1 + 0.15 * Math.max(0, 1 - (local - 0.35) / 0.25);
  const alpha =
    Math.min(1, local / 0.25) *
    (1 - ramp(t, BANNER_OUT, BANNER_OUT + 0.6)) *
    fade;
  if (alpha <= 0) return;
  const bigSize = Math.min(130, (width * 0.96) / Math.max(4, b.big.length));
  const smallSize = Math.min(39, width * 0.072);
  g.save();
  g.globalAlpha = alpha;
  g.translate(width / 2, height * 0.4);
  g.scale(pop, pop);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.shadowColor = b.glow;
  g.shadowBlur = 22;
  g.fillStyle = b.smallColor;
  g.font = `600 ${Math.round(smallSize)}px ${FONT}`;
  g.fillText(b.small, 0, -bigSize * 0.25 - smallSize);
  g.font = `800 ${Math.round(bigSize)}px ${FONT}`;
  const half = g.measureText(b.big).width / 2;
  const fill = b.across
    ? g.createLinearGradient(-half, 0, half, 0)
    : g.createLinearGradient(0, -bigSize * 0.1, 0, bigSize * 0.75);
  b.fill.forEach((c, i) => {
    fill.addColorStop(i / Math.max(1, b.fill.length - 1), c);
  });
  g.fillStyle = fill;
  g.fillText(b.big, 0, bigSize * 0.32);
  g.restore();
}

/** Long-lived pieces (diyas, the moon) fade in and out at their ends. */
const lifeFade = (p: Particle) =>
  Math.min(1, p.age / 0.4) * Math.min(1, (p.ttl - p.age) / 0.6);

function starPath(g: CanvasRenderingContext2D, r: number) {
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const rr = i % 2 === 0 ? r : r * 0.35;
    const a = (i / 8) * Math.PI * 2;
    g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.closePath();
}

/** A clay lamp: a bowl with a glowing, flickering flame. */
function drawDiya(g: CanvasRenderingContext2D, p: Particle) {
  const s = p.size;
  g.globalAlpha *= lifeFade(p);
  const glow = g.createRadialGradient(p.x, p.y - s, 0, p.x, p.y - s, s * 3);
  glow.addColorStop(0, "rgba(255, 196, 80, 0.55)");
  glow.addColorStop(1, "rgba(255, 140, 0, 0)");
  g.fillStyle = glow;
  g.beginPath();
  g.arc(p.x, p.y - s, s * 3, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#b4441a";
  g.beginPath();
  g.ellipse(p.x, p.y, s * 1.25, s * 0.7, 0, 0, Math.PI);
  g.fill();
  g.fillStyle = "#f59e0b";
  g.fillRect(p.x - s * 1.25, p.y - s * 0.12, s * 2.5, s * 0.24);
  const f = 1 + Math.sin(p.age * 19 + p.rot) * 0.08 + Math.random() * 0.06;
  const top = p.y - s * 1.9 * f;
  g.fillStyle = "#ffd166";
  g.beginPath();
  g.moveTo(p.x, top);
  g.quadraticCurveTo(p.x + s * 0.55, p.y - s * 0.6, p.x, p.y - s * 0.2);
  g.quadraticCurveTo(p.x - s * 0.55, p.y - s * 0.6, p.x, top);
  g.fill();
  g.fillStyle = "#fff6d5";
  g.beginPath();
  g.ellipse(p.x, p.y - s * 0.6, s * 0.16, s * 0.32, 0, 0, Math.PI * 2);
  g.fill();
}

/** A crescent moon with a soft halo: the full disc clipped by a second,
 * offset one. */
function drawMoon(g: CanvasRenderingContext2D, p: Particle) {
  const r = p.size;
  g.globalAlpha *= lifeFade(p);
  const halo = g.createRadialGradient(p.x, p.y, r * 0.6, p.x, p.y, r * 2.2);
  halo.addColorStop(0, "rgba(255, 230, 150, 0.35)");
  halo.addColorStop(1, "rgba(255, 230, 150, 0)");
  g.fillStyle = halo;
  g.beginPath();
  g.arc(p.x, p.y, r * 2.2, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.beginPath();
  g.rect(p.x - r * 2, p.y - r * 2, r * 4, r * 4);
  g.arc(p.x + r * 0.45, p.y - r * 0.2, r * 0.85, 0, Math.PI * 2);
  g.clip("evenodd");
  const gold = g.createLinearGradient(p.x - r, p.y - r, p.x + r, p.y + r);
  gold.addColorStop(0, "#fff3b0");
  gold.addColorStop(1, "#f5c542");
  g.fillStyle = gold;
  g.beginPath();
  g.arc(p.x, p.y, r, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

export function drawParticle(g: CanvasRenderingContext2D, p: Particle) {
  const t = p.age / p.ttl;
  const fade = 1 - t * t;
  switch (p.kind) {
    case "streak":
    case "rocket": {
      // Dash length follows speed, so it shrinks as the shell slows.
      const k = p.kind === "rocket" ? 0.05 : 0.07;
      g.globalAlpha *= p.kind === "rocket" ? 1 : fade;
      g.strokeStyle = p.color;
      g.lineWidth = p.size;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(p.x - p.vx * k, p.y - p.vy * k);
      g.stroke();
      return;
    }
    case "spark":
    case "glitter": {
      const flicker =
        p.kind === "glitter" ? Math.random() : 0.6 + Math.random() * 0.4;
      g.globalAlpha *= fade * flicker;
      g.fillStyle = p.color;
      g.beginPath();
      g.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      g.fill();
      return;
    }
    case "confetti": {
      g.globalAlpha *= Math.min(1, (1 - t) * 4);
      g.fillStyle = p.color;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      // Flip around its long side, like a paper strip tumbling.
      g.scale(1, Math.max(0.05, Math.abs(Math.cos(p.rot * 1.7))));
      g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      g.restore();
      return;
    }
    case "puff": {
      // A cloud of colour powder: grows fast, then thins out.
      const e = 1 - (1 - t) ** 3;
      const r = p.size * (0.35 + 0.9 * e);
      const cloud = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      cloud.addColorStop(0, p.color);
      cloud.addColorStop(0.55, p.color);
      cloud.addColorStop(1, "rgba(255,255,255,0)");
      g.globalAlpha *= (1 - t) * 0.85;
      g.fillStyle = cloud;
      g.beginPath();
      g.arc(p.x, p.y, r, 0, Math.PI * 2);
      g.fill();
      return;
    }
    case "star": {
      // Twinkle: grow in, shimmer, fade.
      const s = t < 0.2 ? t / 0.2 : 1;
      g.globalAlpha *=
        fade * (0.65 + 0.35 * Math.sin(p.age * 12 + (p.big ?? 0)));
      g.fillStyle = p.color;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      starPath(g, p.size * s);
      g.fill();
      g.restore();
      return;
    }
    case "diya":
      return drawDiya(g, p);
    case "moon":
      return drawMoon(g, p);
    case "fountain":
      return;
  }
}
