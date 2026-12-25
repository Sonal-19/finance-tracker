import * as THREE from "three";

import { buildGifts } from "./gift-models";

export const TREE_IN = [0.15, 0.4];
export const TREE_IN_FOR = 1.2;
export const GIFT_IN = 1.05;
export const GIFT_STEP = 0.16;
export const GIFT_IN_FOR = 0.75;
export const OUT = 7.4;

export const ORNAMENT_COLORS = [
  0xd62839, 0xf6c344, 0x2b59c3, 0xe5e5e5, 0xb5179e,
];

export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T>(xs: readonly T[]): T =>
  xs[Math.floor(Math.random() * xs.length)] as T;

export type Keep = <T extends THREE.BufferGeometry | THREE.Material>(x: T) => T;

export type Kit = {
  keep: Keep;
  star: THREE.BufferGeometry;
  gold: THREE.Material;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  trees: THREE.Group[];
  gifts: THREE.Group[];
  bulbs: THREE.MeshStandardMaterial[];
};

export function starGeometry(outer: number, inner: number, depth: number) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.6,
    bevelSize: outer * 0.12,
    bevelSegments: 3,
  });
  g.center();
  return g;
}

export function tierGeometry(radius: number, height: number) {
  const pts: THREE.Vector2[] = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = radius * (1 - t) ** 1.25;
    pts.push(new THREE.Vector2(Math.max(r, 0.001), t * height));
  }
  pts.unshift(new THREE.Vector2(0.001, -height * 0.04));
  pts.splice(1, 0, new THREE.Vector2(radius * 0.92, -height * 0.05));
  const g = new THREE.LatheGeometry(pts, 28);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const k = 1 + Math.sin(a * 9) * 0.045;
    pos.setX(i, x * k);
    pos.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return g;
}

export function buildKit(): Kit {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const keep: Keep = (x) => {
    if (x instanceof THREE.BufferGeometry) geometries.push(x);
    else materials.push(x);
    return x;
  };

  const needles = keep(
    new THREE.MeshStandardMaterial({
      color: 0x1f7a3a,
      roughness: 0.62,
      metalness: 0.05,
    }),
  );
  const needlesDark = keep(
    new THREE.MeshStandardMaterial({
      color: 0x165c2c,
      roughness: 0.7,
      metalness: 0.05,
    }),
  );
  const snow = keep(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }),
  );
  const bark = keep(
    new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.85 }),
  );
  const potMat = keep(
    new THREE.MeshStandardMaterial({
      color: 0xb71c1c,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );
  const gold = keep(
    new THREE.MeshStandardMaterial({
      color: 0xf6c344,
      metalness: 1,
      roughness: 0.22,
      emissive: 0x7a5200,
      emissiveIntensity: 0.35,
    }),
  );
  const ornamentMats = ORNAMENT_COLORS.map((c) =>
    keep(
      new THREE.MeshStandardMaterial({
        color: c,
        metalness: 0.85,
        roughness: 0.16,
      }),
    ),
  );
  const bulbColors = [0xfff1a8, 0xff8a65, 0x8fd3ff, 0xfff1a8];
  const bulbs = bulbColors.map((c) =>
    keep(
      new THREE.MeshStandardMaterial({
        color: c,
        emissive: c,
        emissiveIntensity: 1.6,
        roughness: 0.3,
      }),
    ),
  );

  const tiers = [
    keep(tierGeometry(1.55, 1.7)),
    keep(tierGeometry(1.2, 1.5)),
    keep(tierGeometry(0.85, 1.3)),
  ];
  const snowCap = keep(new THREE.SphereGeometry(0.2, 16, 12));
  const trunk = keep(new THREE.CylinderGeometry(0.22, 0.28, 0.6, 16));
  const pot = keep(new THREE.CylinderGeometry(0.55, 0.42, 0.55, 24));
  const potRim = keep(new THREE.TorusGeometry(0.55, 0.06, 10, 32));
  const ball = keep(new THREE.SphereGeometry(0.13, 18, 14));
  const bulb = keep(new THREE.SphereGeometry(0.055, 10, 8));
  const star = keep(starGeometry(0.42, 0.18, 0.1));

  const garland = keep(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(
        Array.from({ length: 40 }, (_, i) => {
          const t = i / 39;
          const y = 3.55 - t * 3.3;
          const r = 0.25 + t * 1.25;
          const a = t * Math.PI * 2 * 3.2;
          return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
        }),
      ),
      160,
      0.03,
      6,
    ),
  );

  const makeTree = (snowy: boolean) => {
    const tree = new THREE.Group();
    const t = new THREE.Mesh(trunk, bark);
    t.position.y = -0.05;
    tree.add(t);
    const p = new THREE.Mesh(pot, potMat);
    p.position.y = -0.45;
    tree.add(p);
    const rim = new THREE.Mesh(potRim, gold);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.18;
    tree.add(rim);

    const bases = [0.2, 1.25, 2.2];
    tiers.forEach((g, i) => {
      const m = new THREE.Mesh(g, i % 2 ? needlesDark : needles);
      m.position.y = bases[i] ?? 0;
      tree.add(m);
    });

    const place = (
      mesh: THREE.Mesh,
      tier: number,
      along: number,
      angle: number,
      out = 1,
    ) => {
      const radius = [1.55, 1.2, 0.85][tier] ?? 1;
      const height = [1.7, 1.5, 1.3][tier] ?? 1;
      const r = radius * (1 - along) ** 1.25 * out;
      mesh.position.set(
        Math.cos(angle) * r,
        (bases[tier] ?? 0) + along * height,
        Math.sin(angle) * r,
      );
      tree.add(mesh);
    };
    for (let tier = 0; tier < 3; tier++) {
      const n = [9, 7, 5][tier] ?? 5;
      for (let i = 0; i < n; i++) {
        place(
          new THREE.Mesh(ball, pick(ornamentMats)),
          tier,
          rand(0.08, 0.32),
          (i / n) * Math.PI * 2 + rand(-0.2, 0.2),
          1.04,
        );
      }
      const lights = [14, 11, 8][tier] ?? 8;
      for (let i = 0; i < lights; i++) {
        place(
          new THREE.Mesh(bulb, bulbs[i % bulbs.length]),
          tier,
          rand(0.35, 0.75),
          (i / lights) * Math.PI * 2 + rand(-0.15, 0.15),
          1.03,
        );
      }
    }
    tree.add(new THREE.Mesh(garland, gold));

    if (snowy) {
      for (let tier = 0; tier < 3; tier++) {
        for (let i = 0; i < 6; i++) {
          const s = new THREE.Mesh(snowCap, snow);
          s.scale.set(1.3, 0.45, 1.1);
          place(s, tier, rand(0.02, 0.12), rand(0, Math.PI * 2), 0.96);
        }
      }
    }

    const top = new THREE.Mesh(star, gold);
    top.position.y = 3.72;
    tree.add(top);
    tree.children.forEach((c) => {
      c.position.y -= 1.6;
    });
    return tree;
  };

  const trees = [makeTree(true), makeTree(false)];
  return {
    keep,
    star,
    gold,
    geometries,
    materials,
    trees,
    gifts: buildGifts(keep),
    bulbs,
  };
}
