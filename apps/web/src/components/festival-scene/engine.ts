/**
 * The festival shows (System config → New Year / Diwali / Holi / Eid scene),
 * on one full-screen 2D canvas that ignores the pointer and is removed when
 * the show ends. About 8 seconds: the festival's programme (programmes.ts)
 * under an optional night sky, with its banner popping up in the middle.
 * The particle recipes come from the festive tap bursts in the reference
 * project; the iPhone (FestivalKit.swift) and Android (FestivalKit.kt) run
 * the same shows.
 */
import {
  drawBanner,
  drawParticle,
  drawSky,
  type Particle,
  pick,
  ramp,
  rand,
} from "./draw";
import { type Look, SHOW, type Stage } from "./programmes";

export type FestivalHandle = { stop(): void };

/** The Christmas scene's layer: over the page, under the sheets. */
const Z_INDEX = 60;
const MAX_PARTICLES = 1100;

export function startFestival(look: Look, onDone: () => void): FestivalHandle {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    pointerEvents: "none",
    zIndex: String(Z_INDEX),
  });
  const g = canvas.getContext("2d");
  if (!g) {
    onDone();
    return { stop() {} };
  }
  document.body.appendChild(canvas);

  let particles: Particle[] = [];
  /** Pieces made during a frame (trails, sparks, shells), kept next frame. */
  let born: Particle[] = [];
  const stage: Stage = {
    width: 0,
    height: 0,
    unit: 1,
    add(p) {
      if (particles.length + born.length >= MAX_PARTICLES) return;
      born.push({
        vx: 0,
        vy: 0,
        age: 0,
        ttl: 1,
        size: 2,
        color: "#fff",
        rot: 0,
        vr: 0,
        drag: 1,
        gravity: 0,
        ...p,
      });
    },
  };
  const resize = () => {
    // Capped at 2x: sharper costs fill rate on phones for nothing.
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    stage.width = window.innerWidth;
    stage.height = window.innerHeight;
    stage.unit = Math.min(
      1.6,
      Math.max(0.85, Math.min(stage.width, stage.height) / 420),
    );
    canvas.width = Math.round(stage.width * dpr);
    canvas.height = Math.round(stage.height * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener("resize", resize);

  /** A firework shell: a ring of streaks, slow embers, then glitter. */
  const burst = (x: number, y: number, colors: string[], scale: number) => {
    const u = stage.unit * scale;
    const count = Math.round(34 * Math.min(1.3, scale + 0.15));
    const offset = Math.random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const a = offset + (i / count) * Math.PI * 2 + rand(-0.06, 0.06);
      const s = 290 * u * rand(0.75, 1.05);
      stage.add({
        kind: "streak",
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        ttl: rand(0.8, 1.05),
        size: rand(2, 3) * stage.unit,
        color: pick(colors),
        drag: 0.05,
        gravity: 70 * u,
      });
    }
    for (let i = 0; i < count / 2; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 250 * u * rand(0.1, 0.55);
      stage.add({
        kind: "spark",
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        ttl: rand(0.8, 1.4),
        size: rand(1.2, 2.2) * stage.unit,
        color: pick(colors),
        drag: 0.08,
        gravity: 90 * u,
      });
    }
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = rand(40, 110) * u;
      stage.add({
        kind: "glitter",
        x: x + Math.cos(a) * d,
        y: y + Math.sin(a) * d,
        ttl: rand(0.5, 0.9),
        size: rand(1, 1.8) * stage.unit,
        color: "#fff6d5",
        gravity: 30,
        age: -rand(0.55, 0.9),
      });
    }
  };

  /** What moving pieces leave behind each frame. */
  const emit = (p: Particle) => {
    const u = stage.unit;
    if (p.kind === "rocket" && Math.random() < 0.7)
      stage.add({
        kind: "spark",
        x: p.x,
        y: p.y,
        vx: rand(-20, 20),
        vy: rand(10, 50),
        ttl: rand(0.25, 0.45),
        size: rand(0.8, 1.5) * u,
        color: "#ffd9a0",
        gravity: 60,
      });
    if (p.kind === "fountain" && p.colors)
      for (let i = 0; i < 2; i++)
        stage.add({
          kind: "spark",
          x: p.x + rand(-3, 3),
          y: p.y,
          vx: rand(-70, 70) * u,
          vy: -rand(380, 560) * u,
          ttl: rand(0.7, 1.1),
          size: rand(1.2, 2.4) * u,
          color: pick(p.colors),
          drag: 0.3,
          gravity: 520 * u,
        });
  };

  look.programme(stage);
  particles = born;
  born = [];

  let clock = 0;
  let last = performance.now();
  /** A frame advances the show 0.05 s at most, so on a struggling device it
   * would crawl on for minutes; past this real time it fades out anyway. */
  const deadline = last + (SHOW + 2) * 1000;
  let frame = 0;
  /** Set by stop(): the time it began fading out early. */
  let stopAt: number | null = null;
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", resize);
    canvas.remove();
    particles = [];
    onDone();
  };

  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    if (now > deadline && stopAt === null) stopAt = clock;
    const out = stopAt === null ? 1 : 1 - ramp(clock, stopAt, stopAt + 0.4);
    if (out <= 0) return finish();
    const { width, height } = stage;

    g.clearRect(0, 0, width, height);
    if (look.sky)
      drawSky(
        g,
        width,
        height,
        look.sky,
        ramp(clock, 0, 0.6) * (1 - ramp(clock, SHOW, SHOW + 1)) * out,
      );

    particles = particles.filter((p) => {
      p.age += dt;
      if (p.age < 0) return true;
      if (p.age >= p.ttl) {
        if (p.kind === "rocket" && p.colors)
          burst(p.x, p.y, p.colors, p.big ?? 1);
        return false;
      }
      const keep = p.drag ** dt;
      p.vx *= keep;
      p.vy = p.vy * keep + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      emit(p);
      g.globalAlpha = out;
      drawParticle(g, p);
      return true;
    });
    particles.push(...born);
    born = [];

    drawBanner(g, width, height, look.banner, clock, out);
    g.globalAlpha = 1;

    if (clock > SHOW + 1 && particles.length === 0) return finish();
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);

  return {
    stop() {
      if (stopAt === null) stopAt = clock;
    },
  };
}
