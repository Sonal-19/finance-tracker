/**
 * The Christmas scene's snow: six-armed crystal flakes in three depths
 * (far, middle, near) that drift and sway on the way down. The apps'
 * ChristmasSceneKit draws the same layers.
 */

import * as THREE from "three";

import { rand } from "./models";

/** Snow: flakes per layer (far, middle, near), their size and fall speed. */
const SNOW_LAYERS = [
  { n: 170, size: 0.32, speed: [1.1, 1.9], z: [-14, -4] },
  { n: 110, size: 0.55, speed: [1.6, 2.6], z: [-4, 6] },
  { n: 36, size: 0.95, speed: [2.4, 3.4], z: [6, 14] },
] as const;

/** A six-armed snow crystal with a soft glow, edged in a faint blue so it
 * still shows over a white page. */
function flakeTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d");
  if (x) {
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,0.9)");
    g.addColorStop(0.3, "rgba(255,255,255,0.35)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    x.translate(64, 64);
    x.lineCap = "round";
    const arms = (width: number, style: string) => {
      x.strokeStyle = style;
      x.lineWidth = width;
      for (let i = 0; i < 6; i++) {
        x.save();
        x.rotate((i * Math.PI) / 3);
        x.beginPath();
        x.moveTo(0, 0);
        x.lineTo(0, -50);
        // Two pairs of branches on each arm.
        for (const [at, len] of [
          [20, 14],
          [34, 10],
        ] as const) {
          x.moveTo(0, -at);
          x.lineTo(-len, -at - len);
          x.moveTo(0, -at);
          x.lineTo(len, -at - len);
        }
        x.stroke();
        x.restore();
      }
    };
    arms(9, "rgba(110,145,190,0.55)");
    arms(5, "rgba(255,255,255,1)");
    x.fillStyle = "#fff";
    x.beginPath();
    x.arc(0, 0, 7, 0, Math.PI * 2);
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Adds the snow to `scene`, spread over half the view (`halfW`, `halfH`
 * at depth 0) seen from `camZ`. */
export function makeSnow(
  scene: THREE.Scene,
  camZ: number,
  halfW: number,
  halfH: number,
) {
  const flake = flakeTexture();
  const layers = SNOW_LAYERS.map((l) => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(l.n * 3);
    const vel = new Float32Array(l.n);
    const attr = new THREE.BufferAttribute(pos, 3);
    geo.setAttribute("position", attr);
    const mat = new THREE.PointsMaterial({
      // Icy blue rather than white, so it still shows on the white page.
      color: 0xd6e6f8,
      size: l.size,
      map: flake,
      transparent: true,
      depthWrite: false,
      opacity: 0,
      sizeAttenuation: true,
    });
    scene.add(new THREE.Points(geo, mat));
    for (let i = 0; i < l.n; i++) {
      const z = rand(l.z[0], l.z[1]);
      const k = (camZ - z) / camZ;
      pos[i * 3] = rand(-halfW * 1.2, halfW * 1.2) * k;
      pos[i * 3 + 1] = rand(-halfH, halfH * 1.3) * k;
      pos[i * 3 + 2] = z;
      vel[i] = rand(l.speed[0], l.speed[1]);
    }
    return { l, geo, pos, vel, attr, mat };
  });

  return {
    /** One frame at time t; `on` (0–1) fades it in and out. The view may
     * have changed size since. */
    update(
      t: number,
      on: number,
      view: { camZ: number; w: number; h: number },
    ) {
      const dt = 1 / 60;
      for (const { l, pos, vel, attr, mat } of layers) {
        mat.opacity = 0.95 * on;
        for (let i = 0; i < l.n; i++) {
          const y = i * 3 + 1;
          const z = pos[i * 3 + 2] ?? 0;
          const k = (view.camZ - z) / view.camZ;
          pos[y] = (pos[y] ?? 0) - (vel[i] ?? 1) * dt;
          pos[i * 3] =
            (pos[i * 3] ?? 0) + (Math.sin(t * 1.1 + i * 0.7) * 0.6 + 0.25) * dt;
          if ((pos[y] ?? 0) < -view.h * 1.15 * k) {
            pos[y] = view.h * 1.15 * k;
            pos[i * 3] = rand(-view.w * 1.2, view.w * 1.2) * k;
          }
        }
        attr.needsUpdate = true;
      }
    },
    dispose() {
      for (const sl of layers) {
        sl.geo.dispose();
        sl.mat.dispose();
      }
      flake.dispose();
    },
  };
}
