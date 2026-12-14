/**
 * Christmas scene (System Config → Christmas Scene): two real 3D Christmas
 * trees rise from the bottom corners of the dashboard, one on each side,
 * wrapped gifts pop up between them, everything idles for a few seconds
 * (the trees turn and rock, the fairy lights twinkle, a little snow), then
 * it all sinks back down out of sight. A transparent WebGL canvas over the
 * page that never takes a click; it removes itself when the scene is over.
 *
 * These are its models (trees, gifts, snow); `scene.ts` plays the timeline.
 * The apps (ft-native `Christmas/ChristmasSceneKit.swift`, `christmas/
 * ChristmasSceneKit.kt`) play the same timeline. Loaded with `import()` only on the days it's on,
 * so three.js never weighs on an ordinary dashboard visit.
 */

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// The timeline, in seconds (same on every platform).
/** Left tree starts rising; the right one follows. */
export const TREE_IN = [0.15, 0.4];
export const TREE_IN_FOR = 1.2;
/** First gift pops up; the rest follow, from the middle outwards. */
export const GIFT_IN = 1.05;
export const GIFT_STEP = 0.16;
export const GIFT_IN_FOR = 0.75;
/** Everything goes back down from here (gone about 1.5 s later). */
export const OUT = 7.4;
export const SNOW = 160;

export const GIFT_COLORS: [number, number][] = [
  // box, ribbon
  [0xc62828, 0xf6c344],
  [0x1b7f3b, 0xf3f3f3],
  [0x1f4fbf, 0xf6c344],
  [0xf6c344, 0xc62828],
  [0x7b2cbf, 0xf3f3f3],
  [0xf3f3f3, 0xd62839],
  [0xe85d04, 0x1b7f3b],
];
export const ORNAMENT_COLORS = [
  0xd62839, 0xf6c344, 0x2b59c3, 0xe5e5e5, 0xb5179e,
];

export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T>(xs: readonly T[]): T =>
  xs[Math.floor(Math.random() * xs.length)] as T;

export type Kit = {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  trees: THREE.Group[];
  gifts: THREE.Group[];
  /** Fairy lights, twinkled every frame. */
  bulbs: THREE.MeshStandardMaterial[];
};

/** A five-pointed star, extruded and bevelled. */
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

/** One tier of the tree: a lathe whose skirt curls out at the bottom. */
export function tierGeometry(radius: number, height: number) {
  const pts: THREE.Vector2[] = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // Concave sides that flare into a soft lip.
    const r = radius * (1 - t) ** 1.25;
    pts.push(new THREE.Vector2(Math.max(r, 0.001), t * height));
  }
  pts.unshift(new THREE.Vector2(0.001, -height * 0.04));
  pts.splice(1, 0, new THREE.Vector2(radius * 0.92, -height * 0.05));
  const g = new THREE.LatheGeometry(pts, 28);
  // Ruffle the needles a little so the light catches each tier.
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
  const keep = <T extends THREE.BufferGeometry | THREE.Material>(x: T): T => {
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

  /** A gold garland spiralling down the tree. */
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

    // Ornaments and fairy lights on the tier surfaces.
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
    // Centre the tree on its middle so it tumbles about its own heart.
    tree.children.forEach((c) => {
      c.position.y -= 1.6;
    });
    return tree;
  };

  const box = keep(new RoundedBoxGeometry(1.6, 1.2, 1.6, 4, 0.09));
  const tallBox = keep(new RoundedBoxGeometry(1.2, 1.7, 1.2, 4, 0.08));
  const lid = keep(new RoundedBoxGeometry(1.72, 0.26, 1.72, 4, 0.07));
  const tallLid = keep(new RoundedBoxGeometry(1.3, 0.24, 1.3, 4, 0.06));
  const strap = keep(new THREE.BoxGeometry(1, 1, 1));
  const loop = keep(new THREE.TorusGeometry(0.26, 0.075, 12, 28));
  const knot = keep(new THREE.SphereGeometry(0.13, 16, 12));
  const tail = keep(new THREE.BoxGeometry(0.16, 0.5, 0.03));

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
    const l = new THREE.Mesh(tall ? tallLid : lid, wrap);
    l.position.y = h / 2;
    g.add(l);

    const s1 = new THREE.Mesh(strap, ribbon);
    s1.scale.set(0.24, h + 0.32, w + 0.14);
    s1.position.y = 0.04;
    g.add(s1);
    const s2 = new THREE.Mesh(strap, ribbon);
    s2.scale.set(w + 0.14, h + 0.32, 0.24);
    s2.position.y = 0.04;
    g.add(s2);

    const topY = h / 2 + 0.2;
    for (const side of [-1, 1]) {
      const b = new THREE.Mesh(loop, ribbon);
      b.position.set(side * 0.22, topY + 0.16, 0);
      b.rotation.set(0, Math.PI / 2, side * 0.55);
      b.scale.set(1, 1.15, 1);
      g.add(b);
      const t = new THREE.Mesh(tail, ribbon);
      t.position.set(side * 0.16, topY + 0.02, 0.18);
      t.rotation.set(-1.2, 0, side * 0.6);
      g.add(t);
    }
    const k = new THREE.Mesh(knot, ribbon);
    k.position.y = topY + 0.08;
    g.add(k);
    g.scale.setScalar(0.85);
    return g;
  };

  const trees = [makeTree(true), makeTree(false)];
  const gifts = GIFT_COLORS.map(([b, r], i) => makeGift(b, r, i % 3 === 2));
  return { geometries, materials, trees, gifts, bulbs };
}

/** A soft round dot for snowflakes. */
export function flakeTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d");
  if (x) {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.45, "rgba(255,255,255,0.85)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
