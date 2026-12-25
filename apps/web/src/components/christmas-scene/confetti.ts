import * as THREE from "three";

import { clamp01 } from "./ease";
import { type Keep, rand } from "./models";

const CONFETTI = [0xd62839, 0xf6c344, 0x2bb35a, 0x3f7fe0, 0xffffff, 0xff8a65];

export function buildConfetti(keep: Keep) {
  const N = 220;
  const mesh = new THREE.InstancedMesh(
    keep(new THREE.PlaneGeometry(0.2, 0.13)),
    keep(
      new THREE.MeshBasicMaterial({
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    ),
    N,
  );
  mesh.frustumCulled = false;
  const bits = Array.from({ length: N }, (_, i) => {
    mesh.setColorAt(i, new THREE.Color(CONFETTI[i % CONFETTI.length]));
    return {
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      spin: new THREE.Vector3(),
      life: 0,
      size: 1,
    };
  });
  let next = 0;
  const o = new THREE.Object3D();
  return {
    mesh,
    burst(at: THREE.Vector3, size: number) {
      for (let i = 0; i < 40; i++) {
        const b = bits[next++ % N];
        if (!b) continue;
        const a = rand(0, Math.PI * 2);
        const out = rand(0.5, 4.2);
        b.pos.copy(at);
        b.vel.set(Math.cos(a) * out, rand(5, 11), Math.sin(a) * out * 0.6);
        b.spin.set(rand(-9, 9), rand(-9, 9), rand(-9, 9));
        b.life = rand(1.2, 1.9);
        b.size = size * rand(0.8, 1.4);
      }
    },
    update(dt: number) {
      bits.forEach((b, i) => {
        b.life -= dt;
        if (b.life > 0) {
          b.vel.y -= 11 * dt;
          b.vel.multiplyScalar(1 - 0.9 * dt);
          b.pos.addScaledVector(b.vel, dt);
        }
        o.position.copy(b.pos);
        o.rotation.set(b.spin.x * b.life, b.spin.y * b.life, b.spin.z * b.life);
        o.scale.setScalar(b.life > 0 ? b.size * clamp01(b.life / 0.4) : 0);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
