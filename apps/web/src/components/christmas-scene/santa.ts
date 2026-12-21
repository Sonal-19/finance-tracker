/**
 * Santa Claus in his sleigh, pulled by two reindeer, for the Christmas
 * scene: built from simple solids (ellipsoids, cylinders, cones, tori,
 * boxes) listed in one table of parts (santa-parts.ts), so the iPhone
 * (SantaKit.swift) and Android (SantaKit.kt) build the very same model.
 * The flight below is copied there too: change all three together.
 *
 * Units: Santa's head is about 0.6 across. The team faces +x; the sleigh
 * is the origin. Santa faces +z (towards the camera) in his own group.
 * A part's rotation is R = Ry · Rx · Rz, applied after its size and
 * before its position (three.js order "YXZ").
 */

import * as THREE from "three";

import {
  BOX,
  CONE,
  CYL,
  ELL,
  FUR,
  GLOSS,
  METAL,
  santaParts,
  SKIN,
  TOR,
} from "./santa-parts";

// Groups, each moved on its own: the sleigh (and reins), Santa, his
// waving arm, the near reindeer, the lead reindeer.
export const G_SLEIGH = 0;
export const G_SANTA = 1;
export const G_ARM = 2;
export const G_DEER2 = 3;
export const G_DEER1 = 4;

/** Each group's parent and its place in the parent. */
export const GROUPS: { parent: number; x: number; y: number; z: number }[] = [
  { parent: -1, x: 0, y: 0, z: 0 },
  { parent: G_SLEIGH, x: 0.15, y: 0, z: 0 },
  { parent: G_SANTA, x: 0.46, y: 1.12, z: 0 },
  { parent: G_SLEIGH, x: 2.7, y: 0.3, z: 0 },
  { parent: G_SLEIGH, x: 4.7, y: 0.5, z: 0 },
];
/** The whole team, from the sleigh's back to the lead reindeer's nose. */
export const TEAM_BACK = -1.15;
export const TEAM_FRONT = 6.0;
export const TEAM_LOW = -0.68;
export const TEAM_HIGH = 2.45;

// The flight, in seconds (same on every platform): Santa flies in from
// the left, slows over the middle and waves, then flies off to the right
// before the trees go down.
export const SANTA_IN = 1.5;
export const SANTA_STOP = 3.3;
export const SANTA_GO = 5.3;
export const SANTA_GONE = 7.3;

const c01 = (x: number) => Math.min(1, Math.max(0, x));
const outCubic = (x: number) => 1 - (1 - c01(x)) ** 3;
const inCubic = (x: number) => c01(x) ** 3;
const smooth = (x: number) => {
  const t = c01(x);
  return t * t * (3 - 2 * t);
};

/** Where the team is at time t, given half the view (w, h) at its depth
 * and its scale s. Every platform calls the same maths. */
export function santaPose(t: number, w: number, h: number, s: number) {
  const centre = -((TEAM_BACK + TEAM_FRONT) / 2) * s;
  const startX = -w - TEAM_FRONT * s - 0.5;
  const endX = w - TEAM_BACK * s + 0.5;
  const pIn = c01((t - SANTA_IN) / (SANTA_STOP - SANTA_IN));
  const pHold = c01((t - SANTA_STOP) / (SANTA_GO - SANTA_STOP));
  const pOut = c01((t - SANTA_GO) / (SANTA_GONE - SANTA_GO));
  const drift = 0.8 * s;
  let x: number;
  if (pHold <= 0) x = startX + (centre - startX) * outCubic(pIn);
  else if (pOut <= 0) x = centre + drift * pHold;
  else x = centre + drift + (endX - centre - drift) * inCubic(pOut);
  const y =
    h * 0.42 +
    (1 - outCubic(pIn)) * h * 0.18 +
    inCubic(pOut) * h * 0.3 +
    Math.sin(t * 2.6) * 0.12 * s;
  // Nose down coming in, up going out.
  const pitch = -0.14 * (1 - outCubic(pIn)) + 0.22 * inCubic(pOut);
  // Turned three-quarters to the camera, more while he waves.
  const turn = smooth(pHold * 4) * (1 - smooth(pOut * 3));
  const yaw = -0.3 - 0.25 * turn;
  // Santa looks ahead in flight and at the camera while he waves.
  const santaYaw = 1.2 - 0.65 * turn;
  // The arm comes up, waves, goes down.
  const wave =
    c01((t - SANTA_STOP + 0.1) / 0.4) * (1 - c01((t - SANTA_GO) / 0.4));
  const arm = -2.75 + (2.2 + Math.sin(t * 9) * 0.35) * smooth(wave);
  const visible = t > SANTA_IN && t < SANTA_GONE;
  return { x, y, pitch, yaw, santaYaw, arm, visible };
}

/** How big the team is drawn, given half the view (w, h) at its depth. */
export function santaScale(w: number, h: number) {
  return Math.min(
    (2 * w * 0.72) / (TEAM_FRONT - TEAM_BACK),
    (2 * h * 0.24) / (TEAM_HIGH - TEAM_LOW),
  );
}

/** Builds the team for three.js; `groups` are the movable parts. */
export function buildSanta(
  keep: <T extends THREE.BufferGeometry | THREE.Material>(x: T) => T,
) {
  const unit = {
    [ELL]: keep(new THREE.SphereGeometry(1, 24, 16)),
    [CYL]: keep(new THREE.CylinderGeometry(1, 1, 1, 20)),
    [CONE]: keep(new THREE.ConeGeometry(1, 1, 24).translate(0, 0.5, 0)),
    [BOX]: keep(new THREE.BoxGeometry(1, 1, 1)),
  } as Record<number, THREE.BufferGeometry>;
  const tori = new Map<string, THREE.BufferGeometry>();
  const mats = new Map<string, THREE.Material>();
  const material = (fin: number, color: number) => {
    const key = `${fin}:${color}`;
    let m = mats.get(key);
    if (!m) {
      m = keep(
        fin === FUR
          ? new THREE.MeshPhysicalMaterial({
              color,
              roughness: 1,
              sheen: 1,
              sheenColor: new THREE.Color(0xffffff),
              sheenRoughness: 0.8,
            })
          : fin === SKIN
            ? new THREE.MeshPhysicalMaterial({
                color,
                roughness: 0.55,
                sheen: 0.4,
                sheenColor: new THREE.Color(0xffd6c4),
              })
            : fin === GLOSS
              ? new THREE.MeshPhysicalMaterial({
                  color,
                  roughness: 0.3,
                  clearcoat: 0.8,
                  clearcoatRoughness: 0.2,
                })
              : fin === METAL
                ? new THREE.MeshStandardMaterial({
                    color,
                    metalness: 1,
                    roughness: 0.25,
                    emissive: 0x5a3a00,
                    emissiveIntensity: 0.3,
                  })
                : new THREE.MeshStandardMaterial({ color, roughness: 0.82 }),
      );
      mats.set(key, m);
    }
    return m;
  };

  const groups = GROUPS.map(() => new THREE.Group());
  GROUPS.forEach((gr, i) => {
    const o = groups[i] as THREE.Group;
    o.rotation.order = "YXZ";
    o.position.set(gr.x, gr.y, gr.z);
    if (gr.parent >= 0) (groups[gr.parent] as THREE.Group).add(o);
  });
  for (const p of santaParts()) {
    let geo: THREE.BufferGeometry;
    if (p.kind === TOR) {
      const key = `${p.sx / p.sy}`;
      let tg = tori.get(key);
      if (!tg) {
        tg = keep(
          new THREE.TorusGeometry(p.sx / p.sy, 1, 12, 32).rotateX(Math.PI / 2),
        );
        tori.set(key, tg);
      }
      geo = tg;
    } else geo = unit[p.kind] as THREE.BufferGeometry;
    const m = new THREE.Mesh(geo, material(p.fin, p.color));
    if (p.kind === TOR) m.scale.set(p.sy, p.sy, (p.sy * p.sz) / p.sx);
    else m.scale.set(p.sx, p.sy, p.sz);
    m.rotation.order = "YXZ";
    m.rotation.set(p.rx, p.ry, p.rz);
    m.position.set(p.x, p.y, p.z);
    (groups[p.g] as THREE.Group).add(m);
  }
  return { root: groups[G_SLEIGH] as THREE.Group, groups };
}
