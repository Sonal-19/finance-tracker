import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { playSceneTune } from "../scene-tune";
import { clamp01, inBack, outBack } from "./ease";
import { type GiftView, makeGiftPlay } from "./gift-play";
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
import type { OpenableGift } from "./openable-gift";
import { buildSanta, poseSanta, santaScale } from "./santa";
import { makeSnow } from "./snow";

export type SceneHandle = { stop(): void };

const SANTA_Z = -2;

type Actor = {
  obj: THREE.Object3D;
  gift?: OpenableGift;
  tree: boolean;
  side: number;
  index: number;
  x: number;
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

const bottomOf = (o: THREE.Object3D) =>
  -new THREE.Box3().setFromObject(o).min.y;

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
    canvas.remove();
    onDone?.();
    return { stop() {} };
  }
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
  const santa = buildSanta(kit.keep);
  const treeBox = new THREE.Box3().setFromObject(
    kit.trees[0] as THREE.Object3D,
  );
  const treeBottom = -treeBox.min.y;
  const treeH = treeBox.max.y - treeBox.min.y;
  const treeHalfW = (treeBox.max.x - treeBox.min.x) / 2;
  const play = makeGiftPlay(scene, kit, santa, kit.gifts.map(bottomOf));

  const actors: Actor[] = [];
  const team = santa.root;
  team.rotation.order = "YXZ";
  team.visible = false;
  scene.add(team);
  let santaView = { w: 10, h: 10, s: 1 };
  const poseTeam = (when: number) =>
    poseSanta(
      santa,
      when,
      santaView.w,
      santaView.h,
      santaView.s,
      SANTA_Z,
      play.times,
    );
  const giftView: GiftView = { camera, w: 1, h: 1 };
  let halfW = 10;
  let halfH = 10;
  const at = (z: number) => {
    const k = (camera.position.z - z) / camera.position.z;
    return { h: halfH * k, w: halfW * k };
  };

  const layout = () => {
    for (const a of actors) scene.remove(a.obj);
    actors.length = 0;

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

    const giftZ = 3;
    const gv = at(giftZ);
    const n = gv.w > 12 ? 6 : 4;
    for (const r of play.row) r.gift.track(giftView, false);
    play.row.slice(0, n).forEach((r, i) => {
      const obj = r.gift.obj;
      const gs = ts * r.size;
      obj.scale.setScalar(0.85 * gs);
      const restY = -gv.h + r.bottom * gs;
      const span = gv.w * 0.66;
      const x = -span + (2 * span * i) / (n - 1) + r.nudge;
      actors.push({
        obj,
        gift: r.gift,
        tree: false,
        side: 0,
        index: i,
        x,
        restY,
        hideY: restY - 2.5 * gs - 2,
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
    });

    const sv = at(SANTA_Z);
    santaView = { w: sv.w, h: sv.h, s: santaScale(sv.w, sv.h) };
    team.scale.setScalar(santaView.s);
    play.layout(at, ts, santaView.s, poseTeam);
  };

  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = w < 640 ? 40 : 34;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // The canvas is 100vh, taller than the window on a phone.
    giftView.w = canvas.clientWidth || w;
    giftView.h = canvas.clientHeight || h;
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
    play.dispose();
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
    const step = Math.min(clock.getDelta(), 1 / 20);
    t += step;

    for (const a of actors) {
      const o = a.obj;
      const inP = clamp01((t - a.inAt) / a.inFor);
      const outP = clamp01((t - a.outAt) / a.outFor);
      const up = outBack(inP, a.tree ? 1.2 : 1.9) * (1 - inBack(outP));
      o.visible = inP > 0 && outP < 1;
      o.position.set(a.x, a.hideY + (a.restY - a.hideY) * up, a.tree ? 0 : 3);
      if (a.tree) {
        const spinIn = (1 - outBack(inP, 1.2)) * -a.side * 2.2;
        const spinOut = inBack(outP) * a.side * 1.6;
        o.rotation.set(
          Math.sin(t * 0.9 + a.index) * 0.04,
          a.yaw + spinIn + spinOut + Math.sin(t * 0.7 + a.index * 2) * 0.32,
          Math.sin(t * 1.1 + a.index) * 0.035 * (1 - outP),
        );
      } else {
        const loose = 1 - outBack(inP, 1.2) + inBack(outP);
        o.rotation.set(
          a.tumble.x * loose + Math.sin(t * 2.2 + a.index) * 0.05,
          a.yaw + a.tumble.y * loose + Math.sin(t * 0.9 + a.index) * 0.12,
          a.tumble.z * loose + Math.cos(t * 2 + a.index) * 0.05,
        );
        o.position.y += Math.sin(t * 2.4 + a.index * 1.3) * 0.06 * up;
        a.gift?.update(t);
        a.gift?.track(giftView, inP > 0.5 && outP <= 0);
      }
    }

    poseTeam(t);
    play.update(t, step, giftView);

    kit.bulbs.forEach((m, i) => {
      m.emissiveIntensity = 1.1 + Math.sin(t * 5 + i * 1.7) * 0.9;
    });

    snow.update(t, Math.min(clamp01(t / 1), 1 - clamp01((t - OUT) / 1.4)), {
      camZ: camera.position.z,
      w: halfW,
      h: halfH,
    });

    renderer.render(scene, camera);

    if (play.gone(t) && actors.every((a) => t > a.outAt + a.outFor)) {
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
      play.close();
      setTimeout(cleanup, 450);
    },
  };
}
