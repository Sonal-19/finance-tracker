import * as THREE from "three";

import { clamp01, smooth } from "./ease";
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

const G_SLEIGH = 0;
const G_SANTA = 1;
const G_ARM = 2;
const G_DEER2 = 3;
const G_DEER1 = 4;

export const GROUPS: { parent: number; x: number; y: number; z: number }[] = [
  { parent: -1, x: 0, y: 0, z: 0 },
  { parent: G_SLEIGH, x: 0.15, y: 0, z: 0 },
  { parent: G_SANTA, x: 0.46, y: 1.12, z: 0 },
  { parent: G_SLEIGH, x: 2.7, y: 0.3, z: 0 },
  { parent: G_SLEIGH, x: 4.7, y: 0.5, z: 0 },
];
export const TEAM_BACK = -1.15;
export const TEAM_FRONT = 6.0;
export const TEAM_LOW = -0.68;
export const TEAM_HIGH = 2.45;

export const SANTA_IN = 1.5;
export const SANTA_STOP = 3.3;
export const SANTA_GO = 5.3;
export const SANTA_GONE = 7.3;

const outCubic = (x: number) => 1 - (1 - clamp01(x)) ** 3;
const inCubic = (x: number) => clamp01(x) ** 3;

function santaPose(t: number, w: number, h: number, s: number) {
  const centre = -((TEAM_BACK + TEAM_FRONT) / 2) * s;
  const startX = -w - TEAM_FRONT * s - 0.5;
  const endX = w - TEAM_BACK * s + 0.5;
  const pIn = clamp01((t - SANTA_IN) / (SANTA_STOP - SANTA_IN));
  const pHold = clamp01((t - SANTA_STOP) / (SANTA_GO - SANTA_STOP));
  const pOut = clamp01((t - SANTA_GO) / (SANTA_GONE - SANTA_GO));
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
  const pitch = -0.14 * (1 - outCubic(pIn)) + 0.22 * inCubic(pOut);
  const turn = smooth(pHold * 4) * (1 - smooth(pOut * 3));
  const yaw = -0.3 - 0.25 * turn;
  const santaYaw = 1.2 - 0.65 * turn;
  const wave =
    clamp01((t - SANTA_STOP + 0.1) / 0.4) * (1 - clamp01((t - SANTA_GO) / 0.4));
  const arm = -2.75 + (2.2 + Math.sin(t * 9) * 0.35) * smooth(wave);
  const visible = t > SANTA_IN && t < SANTA_GONE;
  return { x, y, pitch, yaw, santaYaw, arm, visible };
}

export function santaScale(w: number, h: number) {
  return Math.min(
    (2 * w * 0.72) / (TEAM_FRONT - TEAM_BACK),
    (2 * h * 0.24) / (TEAM_HIGH - TEAM_LOW),
  );
}

const REACH = 0.8;
export const PICK = 0.52;
const HOLD = 0.24;
const LOWER = 0.45;
const SHOULDER = new THREE.Vector3(-0.45, 1.12, 0);
const HAND = new THREE.Vector3(-0.28, -0.74, 0.28);
const HAND_DIR = HAND.clone().normalize();
const TO_SACK = new THREE.Vector3(-0.6, 0.38, -0.1).normalize();
const TO_SIDE = new THREE.Vector3(-0.7, 0.2, 0.68).normalize();
const STRETCH = 0.35;
const ARM_DOWN = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

export function poseSanta(
  santa: ReturnType<typeof buildSanta>,
  t: number,
  w: number,
  h: number,
  s: number,
  z: number,
  drops: readonly number[],
) {
  const { root, groups: g, dropArm } = santa;
  const p = santaPose(t, w, h, s);
  root.visible = p.visible;
  root.position.set(p.x, p.y, z);
  root.rotation.set(0, p.yaw, p.pitch);
  (g[G_SANTA] as THREE.Object3D).rotation.y = p.santaYaw;
  (g[G_ARM] as THREE.Object3D).rotation.z = p.arm;
  [G_DEER2, G_DEER1].forEach((d, i) => {
    const o = g[d] as THREE.Object3D;
    o.position.y = (i ? 0.5 : 0.3) + Math.sin(t * 7 + i * 1.6) * 0.05;
    o.rotation.z = Math.sin(t * 7 + i * 1.6 + 0.8) * 0.07;
  });

  const aim = (dir: THREE.Vector3) =>
    new THREE.Quaternion().setFromUnitVectors(
      HAND_DIR,
      dir.clone().applyAxisAngle(UP, -p.santaYaw),
    );
  const next = drops.find((at) => t < at);
  const last = drops.findLast((at) => t >= at);
  const q = dropArm.quaternion;
  q.copy(ARM_DOWN);
  let stretch = 0;
  if (last !== undefined && t - last < LOWER) {
    const down = smooth((t - last) / LOWER);
    q.copy(aim(TO_SIDE)).slerp(ARM_DOWN, down);
    stretch = 1 - down;
  }
  if (next !== undefined) {
    const left = next - t;
    if (left < PICK) {
      stretch = smooth((PICK - left) / (PICK - HOLD));
      q.copy(aim(TO_SACK)).slerp(aim(TO_SIDE), stretch);
    } else if (left < REACH) {
      q.slerp(aim(TO_SACK), smooth((REACH - left) / (REACH - PICK)));
    }
  }
  dropArm.scale.setScalar(1 + STRETCH * stretch);
}

export function santaHand(
  santa: ReturnType<typeof buildSanta>,
  out: THREE.Vector3,
) {
  santa.dropArm.updateWorldMatrix(true, false);
  return santa.dropArm.localToWorld(out.copy(HAND));
}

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
  const dropArm = new THREE.Group();
  dropArm.position.copy(SHOULDER);
  (groups[G_SANTA] as THREE.Group).add(dropArm);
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
    // The near sleeve, cuff and glove are the only parts this far out.
    if (p.g === G_SANTA && p.x < -0.6) {
      m.position.sub(SHOULDER);
      dropArm.add(m);
    } else (groups[p.g] as THREE.Group).add(m);
  }
  return { root: groups[G_SLEIGH] as THREE.Group, groups, dropArm };
}
