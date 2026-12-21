/** The Christmas scene's timeline: see models.ts for what it draws. */

import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { playSceneTune } from "../scene-tune";
import {
  buildKit,
  GIFT_IN,
  GIFT_IN_FOR,
  GIFT_STEP,
  OUT,
  rand,
  TREE_IN,
  TREE_IN_FOR,
} from "./models";
import {
  buildSanta,
  G_ARM,
  G_DEER1,
  G_DEER2,
  G_SANTA,
  santaPose,
  santaScale,
} from "./santa";
import { makeSnow } from "./snow";

export type SceneHandle = { stop(): void };

/** Santa's sleigh flies at this depth. */
const SANTA_Z = -2;

// Easing.
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** Overshoots a little and settles, like a spring. */
const outBack = (x: number, k = 1.5) => {
  const t = clamp01(x) - 1;
  return 1 + (k + 1) * t * t * t + k * t * t;
};
/** Pulls back a touch before it goes. */
const inBack = (x: number, k = 1.4) => {
  const t = clamp01(x);
  return (k + 1) * t * t * t - k * t * t;
};

type Actor = {
  obj: THREE.Object3D;
  tree: boolean;
  /** -1 left, 1 right (trees); gifts: their order. */
  side: number;
  index: number;
  x: number;
  /** Resting height, and how far below the screen it starts and ends. */
  restY: number;
  hideY: number;
  inAt: number;
  inFor: number;
  outAt: number;
  outFor: number;
  scale: number;
  yaw: number;
  tumble: THREE.Vector3;
};

/** Lowest point of a model at scale 1, so it can sit on the screen's edge. */
const bottomOf = (o: THREE.Object3D) =>
  -new THREE.Box3().setFromObject(o).min.y;

/**
 * Plays the scene over the whole window. `onDone` runs once everything has
 * sunk out of sight (or after `stop()`).
 */
export function startChristmasScene(onDone?: () => void): SceneHandle {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100vw",
    height: "100vh",
    pointerEvents: "none",
    zIndex: "60",
    transition: "opacity 450ms ease",
  });
  document.body.appendChild(canvas);

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
    });
  } catch {
    // No WebGL (old browser, disabled GPU): skip it quietly.
    canvas.remove();
    onDone?.();
    return { stop() {} };
  }
  // Only once it can really draw, so there's never music over nothing.
  const tune = playSceneTune("christmas");
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.7;

  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x1a3a26, 0.9));
  const key = new THREE.DirectionalLight(0xfff1d6, 2.2);
  key.position.set(6, 10, 12);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fc4ff, 1.1);
  rim.position.set(-8, 4, -6);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
  camera.position.set(0, 0, 34);

  const kit = buildKit();
  const santa = buildSanta((x) => {
    if (x instanceof THREE.BufferGeometry) kit.geometries.push(x);
    else kit.materials.push(x);
    return x;
  });
  const treeBox = new THREE.Box3().setFromObject(
    kit.trees[0] as THREE.Object3D,
  );
  const treeBottom = -treeBox.min.y;
  const treeH = treeBox.max.y - treeBox.min.y;
  const treeHalfW = (treeBox.max.x - treeBox.min.x) / 2;
  const giftBottoms = kit.gifts.map(bottomOf);

  const actors: Actor[] = [];
  const team = santa.root;
  team.rotation.order = "YXZ";
  team.visible = false;
  scene.add(team);
  let santaView = { w: 10, h: 10, s: 1 };
  let halfW = 10;
  let halfH = 10;
  /** Half the view's height and width at depth z. */
  const at = (z: number) => {
    const k = (camera.position.z - z) / camera.position.z;
    return { h: halfH * k, w: halfW * k };
  };

  /** Puts every piece in its place for the current window size. */
  const layout = () => {
    for (const a of actors) scene.remove(a.obj);
    actors.length = 0;

    // Trees: about a third of the screen's height, a quarter of each
    // hanging off its edge.
    const treeZ = 0;
    const tv = at(treeZ);
    const ts = Math.min((tv.h * 2 * 0.38) / treeH, (tv.w * 1.05) / treeHalfW);
    TREE_IN.forEach((start, i) => {
      const side = i === 0 ? -1 : 1;
      const obj = (kit.trees[i] as THREE.Object3D).clone();
      obj.scale.setScalar(ts);
      const restY = -tv.h + treeBottom * ts * 0.94;
      actors.push({
        obj,
        tree: true,
        side,
        index: i,
        // A little of each tree hangs off its edge.
        x: side * (tv.w - treeHalfW * ts * 0.62),
        restY,
        hideY: restY - treeH * ts - 2,
        inAt: start,
        inFor: TREE_IN_FOR,
        outAt: OUT + 0.35 + i * 0.15,
        outFor: 0.95,
        scale: ts,
        yaw: side * 0.35,
        tumble: new THREE.Vector3(),
      });
      scene.add(obj);
    });

    // Gifts: a row along the bottom, in front of the trees' pots.
    const giftZ = 3;
    const gv = at(giftZ);
    const n = gv.w > 12 ? 6 : 4;
    const order = [...kit.gifts.keys()].sort(() => Math.random() - 0.5);
    for (let i = 0; i < n; i++) {
      const g = order[i % order.length] ?? 0;
      const obj = (kit.gifts[g] as THREE.Object3D).clone();
      const gs = ts * rand(0.5, 0.62);
      obj.scale.multiplyScalar(gs);
      const restY = -gv.h + (giftBottoms[g] ?? 0.6) * gs;
      const span = gv.w * 0.66;
      const x = -span + (2 * span * i) / (n - 1) + rand(-0.25, 0.25);
      actors.push({
        obj,
        tree: false,
        side: 0,
        index: i,
        x,
        restY,
        hideY: restY - 2.5 * gs - 2,
        // From the middle outwards, so it reads as one burst.
        inAt: GIFT_IN + Math.abs(i - (n - 1) / 2) * GIFT_STEP * 1.6,
        inFor: GIFT_IN_FOR,
        outAt: OUT + i * 0.06,
        outFor: 0.55,
        scale: gs,
        yaw: rand(-0.7, 0.7),
        tumble: new THREE.Vector3(
          rand(-2.2, 2.2),
          rand(-2, 2),
          rand(-1.6, 1.6),
        ),
      });
      scene.add(obj);
    }

    // Santa's team, sized to the view at its depth.
    const sv = at(SANTA_Z);
    santaView = { w: sv.w, h: sv.h, s: santaScale(sv.w, sv.h) };
    team.scale.setScalar(santaView.s);
  };

  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = w < 640 ? 40 : 34;
    camera.updateProjectionMatrix();
    halfH =
      Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    halfW = halfH * camera.aspect;
    layout();
  };
  resize();
  window.addEventListener("resize", resize);

  const snow = makeSnow(scene, camera.position.z, halfW, halfH);

  const clock = new THREE.Clock();
  let t = 0;
  let raf = 0;
  let finished = false;

  const cleanup = () => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    tune.stop();
    for (const a of actors) scene.remove(a.obj);
    for (const g of kit.geometries) g.dispose();
    for (const m of kit.materials) m.dispose();
    snow.dispose();
    env.dispose();
    pmrem.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    onDone?.();
  };

  const frame = () => {
    // A hidden tab pauses rAF; never jump a long gap in one step.
    t += Math.min(clock.getDelta(), 1 / 20);

    for (const a of actors) {
      const o = a.obj;
      const inP = clamp01((t - a.inAt) / a.inFor);
      const outP = clamp01((t - a.outAt) / a.outFor);
      const up = outBack(inP, a.tree ? 1.2 : 1.9) * (1 - inBack(outP));
      o.visible = inP > 0 && outP < 1;
      o.position.set(a.x, a.hideY + (a.restY - a.hideY) * up, a.tree ? 0 : 3);
      if (a.tree) {
        // Spins in from the side, then keeps turning and rocking gently;
        // spins away again on the way down.
        const spinIn = (1 - outBack(inP, 1.2)) * -a.side * 2.2;
        const spinOut = inBack(outP) * a.side * 1.6;
        o.rotation.set(
          Math.sin(t * 0.9 + a.index) * 0.04,
          a.yaw + spinIn + spinOut + Math.sin(t * 0.7 + a.index * 2) * 0.32,
          Math.sin(t * 1.1 + a.index) * 0.035 * (1 - outP),
        );
      } else {
        // Pops up tumbling and lands square; bobs a little while it waits.
        const loose = 1 - outBack(inP, 1.2) + inBack(outP);
        o.rotation.set(
          a.tumble.x * loose + Math.sin(t * 2.2 + a.index) * 0.05,
          a.yaw + a.tumble.y * loose + Math.sin(t * 0.9 + a.index) * 0.12,
          a.tumble.z * loose + Math.cos(t * 2 + a.index) * 0.05,
        );
        o.position.y += Math.sin(t * 2.4 + a.index * 1.3) * 0.06 * up;
      }
    }

    // Fairy lights twinkle out of step with each other.
    kit.bulbs.forEach((m, i) => {
      m.emissiveIntensity = 1.1 + Math.sin(t * 5 + i * 1.7) * 0.9;
    });

    // Santa flies across, slows over the middle and waves.
    {
      const p = santaPose(t, santaView.w, santaView.h, santaView.s);
      const g = santa.groups;
      team.visible = p.visible;
      team.position.set(p.x, p.y, SANTA_Z);
      team.rotation.set(0, p.yaw, p.pitch);
      (g[G_SANTA] as THREE.Object3D).rotation.y = p.santaYaw;
      (g[G_ARM] as THREE.Object3D).rotation.z = p.arm;
      // The reindeer gallop through the air, out of step.
      [G_DEER2, G_DEER1].forEach((d, i) => {
        const o = g[d] as THREE.Object3D;
        o.position.y = (i ? 0.5 : 0.3) + Math.sin(t * 7 + i * 1.6) * 0.05;
        o.rotation.z = Math.sin(t * 7 + i * 1.6 + 0.8) * 0.07;
      });
    }

    // Snow comes in with the trees and goes with them; it drifts and
    // sways on the way down.
    snow.update(t, Math.min(clamp01(t / 1), 1 - clamp01((t - OUT) / 1.4)), {
      camZ: camera.position.z,
      w: halfW,
      h: halfH,
    });

    renderer.render(scene, camera);

    if (actors.every((a) => t > a.outAt + a.outFor)) {
      cleanup();
      return;
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return {
    stop() {
      tune.stop();
      canvas.style.opacity = "0";
      setTimeout(cleanup, 450);
    },
  };
}
