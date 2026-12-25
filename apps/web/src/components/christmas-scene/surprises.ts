import * as THREE from "three";

import type { Keep } from "./models";

export function buildParachute(keep: Keep) {
  const g = new THREE.Group();
  const panels = 8;
  const mats = [0xd62839, 0xffffff].map((color) =>
    keep(
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.7,
        side: THREE.DoubleSide,
      }),
    ),
  );
  const step = (Math.PI * 2) / panels;
  const panel = keep(
    new THREE.SphereGeometry(1.7, 6, 10, 0, step, 0, Math.PI * 0.42),
  );
  const string = keep(new THREE.CylinderGeometry(0.018, 0.018, 1, 5));
  const cord = keep(
    new THREE.MeshStandardMaterial({ color: 0xc9a66b, roughness: 0.8 }),
  );
  const knot = new THREE.Vector3(0, 1.1, 0);
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < panels; i++) {
    const m = new THREE.Mesh(panel, mats[i % 2]);
    m.rotation.y = i * step;
    m.position.y = 2.2;
    g.add(m);
    const a = i * step;
    const r = 1.7 * Math.sin(Math.PI * 0.42);
    const rim = new THREE.Vector3(
      Math.cos(a) * r,
      2.2 + 1.7 * Math.cos(Math.PI * 0.42),
      Math.sin(a) * r,
    );
    const along = rim.clone().sub(knot);
    const s = new THREE.Mesh(string, cord);
    s.scale.y = along.length();
    s.position.copy(knot).addScaledVector(along, 0.5);
    s.quaternion.setFromUnitVectors(up, along.normalize());
    g.add(s);
  }
  return g;
}

function caneGeometry() {
  const hook = Array.from({ length: 13 }, (_, i) => {
    const a = (i / 12) * Math.PI;
    return new THREE.Vector3(Math.cos(a) * 0.3 - 0.3, Math.sin(a) * 0.3, 0);
  });
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.9, 0),
    new THREE.Vector3(0, -0.45, 0),
    ...hook,
    new THREE.Vector3(-0.6, -0.15, 0),
  ]);
  const tube = new THREE.TubeGeometry(curve, 120, 0.11, 12);
  const g = tube.toNonIndexed();
  tube.dispose();
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const colors = new Float32Array(uv.count * 3);
  const red = new THREE.Color(0xd62839);
  const white = new THREE.Color(0xffffff);
  for (let i = 0; i < uv.count; i += 3) {
    const u = (uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3;
    const v = (uv.getY(i) + uv.getY(i + 1) + uv.getY(i + 2)) / 3;
    const c = Math.floor((u * 8 + v) * 2) % 2 ? red : white;
    for (let j = 0; j < 3; j++) c.toArray(colors, (i + j) * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

export function buildSurprises(
  keep: Keep,
  starGeometry: THREE.BufferGeometry,
  gold: THREE.Material,
): THREE.Group[] {
  const gloss = (color: number) =>
    keep(
      new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.25,
        clearcoat: 0.8,
        clearcoatRoughness: 0.2,
      }),
    );
  const ball = keep(new THREE.SphereGeometry(1, 24, 18));
  const group = (...parts: THREE.Mesh[]) => {
    const g = new THREE.Group();
    g.add(...parts);
    return g;
  };
  const blob = (
    mat: THREE.Material,
    [x, y, z]: [number, number, number],
    [sx, sy, sz]: [number, number, number],
    rz = 0,
  ) => {
    const m = new THREE.Mesh(ball, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.z = rz;
    return m;
  };

  const star = new THREE.Mesh(starGeometry, gold);
  star.scale.setScalar(1.7);

  const cane = new THREE.Mesh(
    keep(caneGeometry()),
    keep(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.25,
        clearcoat: 0.8,
      }),
    ),
  );
  cane.position.set(0.25, 0.25, 0);

  const biscuit = keep(
    new THREE.MeshStandardMaterial({ color: 0xa8602c, roughness: 0.85 }),
  );
  const icing = gloss(0xffffff);
  const button = gloss(0xd62839);
  const man = group(
    blob(biscuit, [0, 0.5, 0], [0.36, 0.36, 0.13]),
    blob(biscuit, [0, -0.08, 0], [0.33, 0.42, 0.13]),
    blob(biscuit, [-0.38, 0.06, 0], [0.32, 0.13, 0.11], 0.35),
    blob(biscuit, [0.38, 0.06, 0], [0.32, 0.13, 0.11], -0.35),
    blob(biscuit, [-0.2, -0.58, 0], [0.15, 0.34, 0.11], -0.2),
    blob(biscuit, [0.2, -0.58, 0], [0.15, 0.34, 0.11], 0.2),
  );
  for (const side of [-1, 1]) {
    man.add(
      blob(icing, [-0.13, 0.57, side * 0.12], [0.045, 0.045, 0.03]),
      blob(icing, [0.13, 0.57, side * 0.12], [0.045, 0.045, 0.03]),
      blob(icing, [0, 0.38, side * 0.12], [0.13, 0.03, 0.03]),
      blob(button, [0, 0.08, side * 0.13], [0.055, 0.055, 0.03]),
      blob(button, [0, -0.14, side * 0.13], [0.055, 0.055, 0.03]),
    );
  }

  const profile = [
    [0.001, 0.55],
    [0.2, 0.52],
    [0.32, 0.36],
    [0.37, 0.05],
    [0.44, -0.22],
    [0.62, -0.42],
    [0.58, -0.46],
    [0.001, -0.36],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const bell = group(
    new THREE.Mesh(keep(new THREE.LatheGeometry(profile, 32)), gold),
    blob(gold, [0, -0.5, 0], [0.14, 0.14, 0.14]),
    blob(button, [-0.2, 0.64, 0], [0.24, 0.13, 0.1], -0.35),
    blob(button, [0.2, 0.64, 0], [0.24, 0.13, 0.1], 0.35),
    blob(button, [0, 0.6, 0.03], [0.1, 0.1, 0.1]),
  );

  const band = new THREE.Mesh(
    keep(new THREE.TorusGeometry(0.55, 0.05, 10, 40)),
    gold,
  );
  band.rotation.x = Math.PI / 2;
  const cap = new THREE.Mesh(
    keep(new THREE.CylinderGeometry(0.14, 0.14, 0.16, 20)),
    gold,
  );
  cap.position.y = 0.6;
  const bauble = group(
    blob(gloss(0x2b59c3), [0, 0, 0], [0.56, 0.56, 0.56]),
    band,
    cap,
  );

  return [group(star), group(cane), man, bell, bauble];
}
