import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import type { Keep } from "./models";

const GIFT_COLORS: [number, number][] = [
  [0xc62828, 0xf6c344],
  [0x1b7f3b, 0xf3f3f3],
  [0x1f4fbf, 0xf6c344],
  [0xf6c344, 0xc62828],
  [0x7b2cbf, 0xf3f3f3],
  [0xf3f3f3, 0xd62839],
  [0xe85d04, 0x1b7f3b],
];

export function buildGifts(keep: Keep): THREE.Group[] {
  const box = keep(new RoundedBoxGeometry(1.6, 1.2, 1.6, 4, 0.09));
  const tallBox = keep(new RoundedBoxGeometry(1.2, 1.7, 1.2, 4, 0.08));
  const lid = keep(new RoundedBoxGeometry(1.72, 0.26, 1.72, 4, 0.07));
  const tallLid = keep(new RoundedBoxGeometry(1.3, 0.24, 1.3, 4, 0.06));
  const strap = keep(new THREE.BoxGeometry(1, 1, 1));
  const loop = keep(new THREE.TorusGeometry(0.26, 0.075, 12, 28));
  const knot = keep(new THREE.SphereGeometry(0.13, 16, 12));
  const tail = keep(new THREE.BoxGeometry(0.16, 0.5, 0.03));
  const glow = keep(new THREE.MeshBasicMaterial({ color: 0xffe08a }));

  const makeGift = (boxColor: number, ribbonColor: number, tall: boolean) => {
    const wrap = keep(
      new THREE.MeshPhysicalMaterial({
        color: boxColor,
        roughness: 0.38,
        metalness: 0.08,
        clearcoat: 0.6,
        clearcoatRoughness: 0.25,
      }),
    );
    const ribbon = keep(
      new THREE.MeshPhysicalMaterial({
        color: ribbonColor,
        roughness: 0.25,
        metalness: ribbonColor === 0xf6c344 ? 0.9 : 0.15,
        sheen: 1,
        sheenColor: new THREE.Color(ribbonColor),
      }),
    );
    const w = tall ? 1.2 : 1.6;
    const h = tall ? 1.7 : 1.2;
    const g = new THREE.Group();
    g.add(new THREE.Mesh(tall ? tallBox : box, wrap));
    const top = new THREE.Group();
    top.name = "lid";
    top.position.y = h / 2;
    g.add(top);
    top.add(new THREE.Mesh(tall ? tallLid : lid, wrap));
    const inside = new THREE.Mesh(strap, glow);
    inside.scale.set(w * 0.86, 0.02, w * 0.86);
    inside.position.y = h / 2 + 0.005;
    g.add(inside);

    for (const [sx, sz] of [
      [0.24, w + 0.14],
      [w + 0.14, 0.24],
    ] as const) {
      const s = new THREE.Mesh(strap, ribbon);
      s.scale.set(sx, h + 0.11, sz);
      s.position.y = -0.065;
      g.add(s);
      const over = new THREE.Mesh(strap, ribbon);
      over.scale.set(sx, 0.34, sz);
      over.position.y = 0.03;
      top.add(over);
    }

    for (const side of [-1, 1]) {
      const b = new THREE.Mesh(loop, ribbon);
      b.position.set(side * 0.22, 0.36, 0);
      b.rotation.set(0, Math.PI / 2, side * 0.55);
      b.scale.set(1, 1.15, 1);
      top.add(b);
      const t = new THREE.Mesh(tail, ribbon);
      t.position.set(side * 0.16, 0.22, 0.18);
      t.rotation.set(-1.2, 0, side * 0.6);
      top.add(t);
    }
    const k = new THREE.Mesh(knot, ribbon);
    k.position.y = 0.28;
    top.add(k);
    g.scale.setScalar(0.85);
    return g;
  };

  return GIFT_COLORS.map(([b, r], i) => makeGift(b, r, i % 3 === 2));
}
