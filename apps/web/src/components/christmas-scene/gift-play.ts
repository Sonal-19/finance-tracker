import * as THREE from "three";

import { buildConfetti } from "./confetti";
import { clamp01, inBack, outBack } from "./ease";
import { type Kit, OUT, rand } from "./models";
import { giftLayer, OpenableGift } from "./openable-gift";
import { type buildSanta, PICK, santaHand } from "./santa";
import { buildParachute, buildSurprises } from "./surprises";

const DROP_AT = [2.4, 3.3, 4.2, 5.1, 6];
const DROP_AT_NARROW = [2.6, 4.2, 5.8];
const DROP_FOR = 2.4;
const DROPS_OUT = 15;
const OPEN_FOR = 2.8;
const DROP_Z = 6;
const ROW = 6;

type Drop = {
  gift: OpenableGift;
  chute: THREE.Object3D;
  at: number;
  bottom: number;
  scale: number;
  held: number;
  hang: number;
  from: THREE.Vector3;
  push: number;
  to: THREE.Vector3;
  hideY: number;
  yaw: number;
};

export type GiftView = {
  camera: THREE.PerspectiveCamera;
  w: number;
  h: number;
};

function moveDrop(
  d: Drop,
  i: number,
  t: number,
  out: number,
  hand: (v: THREE.Vector3) => THREE.Vector3,
) {
  const o = d.gift.obj;
  const c = d.chute;
  const age = t - d.at;
  const p = clamp01(age / DROP_FOR);
  const landed = age - DROP_FOR;
  o.visible = age > -PICK && out < 1;
  if (age <= 0) {
    c.visible = false;
    if (!o.visible) return;
    hand(o.position).y -= d.hang;
    o.rotation.set(0, d.yaw + 2.4, 0);
    o.scale.setScalar(d.held * Math.max(0.001, clamp01((age + PICK) / 0.18)));
    return;
  }
  const swing = Math.sin(age * 3.4 + i) * (1 - p ** 4) * clamp01(age * 2);
  const glide = p * p * (3 - 2 * p);
  o.position.lerpVectors(d.from, d.to, glide);
  o.position.x +=
    swing * 0.5 * d.scale +
    d.push * 0.3 * (1 - Math.exp(-age / 0.3)) * (1 - glide);
  const drop =
    0.3 * (1 - Math.exp(-((age / 0.4) ** 2))) + 0.45 * p + 0.25 * glide;
  o.position.y = d.from.y + (d.to.y - d.from.y) * drop;
  o.rotation.set(0, d.yaw + (1 - p) * 2.4, swing * 0.2);
  o.scale.setScalar(d.held + (0.85 * d.scale - d.held) * clamp01(age / 0.9));
  if (landed > 0) {
    o.position.y +=
      Math.abs(Math.sin(landed * 7)) * Math.exp(-landed * 4) * d.scale;
    const beat = (landed + i * 0.35) % 1.8;
    if (!d.gift.opened && landed > 1 && beat < 0.45) {
      const hop = Math.sin((beat / 0.45) * Math.PI);
      o.position.y += hop * 0.45 * d.scale;
      o.rotation.z = Math.sin(beat * 28) * 0.1 * hop;
    }
  }
  o.position.y += (d.hideY - d.to.y) * inBack(out);

  const fold = clamp01(landed / 0.45);
  const open = age > 0.3 ? outBack((age - 0.3) / 0.5, 1.6) : 0;
  c.visible = open > 0 && fold < 1;
  c.position.copy(o.position);
  c.position.y += fold * d.scale;
  c.position.z -= fold * 2.6 * d.scale;
  c.rotation.set(0, age * 0.4, swing * 0.2);
  const cs = o.scale.x * (1 - fold * 0.4);
  c.scale.set(
    Math.max(0.001, cs * open),
    Math.max(0.001, cs * (1 - fold)),
    Math.max(0.001, cs * open),
  );
}

export function makeGiftPlay(
  scene: THREE.Scene,
  kit: Kit,
  santa: ReturnType<typeof buildSanta>,
  bottoms: number[],
) {
  const layer = giftLayer();
  const confetti = buildConfetti(kit.keep);
  scene.add(confetti.mesh);
  const parachute = buildParachute(kit.keep);
  const surprises = buildSurprises(kit.keep, kit.star, kit.gold);
  const order = [...kit.gifts.keys()].sort(() => Math.random() - 0.5);
  const times = window.innerWidth < 640 ? DROP_AT_NARROW : DROP_AT;
  const hand = (v: THREE.Vector3) => santaHand(santa, v);
  let now = 0;
  let dropsOut = DROPS_OUT;
  let said: string | null = null;
  let made = 0;

  const burstAt = new THREE.Vector3();
  const allOpen = () => drops.every((d) => d.gift.opened);
  const onOpen = (gift: OpenableGift) => {
    gift.openedAt = now;
    burstAt.copy(gift.obj.position);
    burstAt.y += gift.obj.scale.y;
    confetti.burst(burstAt, gift.obj.scale.y * 1.3);
    if (allOpen())
      dropsOut = Math.min(DROPS_OUT, Math.max(OUT, now + OPEN_FOR));
  };
  const make = (i: number) => {
    const kind = order[i % order.length] ?? 0;
    const gift = new OpenableGift(
      (kit.gifts[kind] as THREE.Object3D).clone(),
      (surprises[made++ % surprises.length] as THREE.Object3D).clone(),
      layer,
      onOpen,
    );
    return { gift, bottom: bottoms[kind] ?? 0.6 };
  };

  // Made before Santa's gifts, so those in front get the tap.
  const row = Array.from({ length: ROW }, (_, i) => ({
    ...make(i),
    size: rand(0.5, 0.62),
    nudge: rand(-0.25, 0.25),
  }));
  const drops: Drop[] = times.map((at, i) => {
    const { gift, bottom } = make(i);
    const chute = parachute.clone();
    gift.obj.visible = false;
    chute.visible = false;
    scene.add(gift.obj, chute);
    return {
      gift,
      chute,
      at,
      bottom,
      scale: 1,
      held: 1,
      hang: 0,
      from: new THREE.Vector3(),
      push: 0,
      to: new THREE.Vector3(),
      hideY: 0,
      yaw: rand(-0.6, 0.6),
    };
  });

  const hint = (t: number) => {
    if (t >= dropsOut) return null;
    if (allOpen()) return "Merry Christmas! 🎄";
    return t > (times[0] ?? 0) + DROP_FOR
      ? "Tap the gifts to open them 🎁"
      : null;
  };

  return {
    times,
    row,
    layout(
      at: (z: number) => { w: number; h: number },
      treeScale: number,
      santaSize: number,
      poseTeam: (t: number) => void,
    ) {
      const { w, h } = at(DROP_Z);
      const scale = treeScale * 0.78;
      const span = w * 0.52;
      drops.forEach((d, i) => {
        d.scale = scale;
        d.held = 0.34 * santaSize;
        d.hang = (d.bottom / 0.85 + 0.35) * d.held;
        poseTeam(d.at - 0.02);
        const before = santa.root.position.x;
        poseTeam(d.at - 0.0001);
        d.push = (santa.root.position.x - before) / 0.02;
        hand(d.from).y -= d.hang;
        d.to.set(
          -span + (2 * span * i) / Math.max(1, drops.length - 1),
          -h + d.bottom * scale + h * 0.03,
          DROP_Z,
        );
        d.hideY = -h - 3 * scale;
      });
    },
    update(t: number, step: number, view: GiftView) {
      now = t;
      drops.forEach((d, i) => {
        const out = clamp01((t - dropsOut - i * 0.07) / 0.55);
        moveDrop(d, i, t, out, hand);
        d.gift.update(t);
        d.gift.track(view, t - d.at > 0.4 && out <= 0);
      });
      confetti.update(step);
      const line = hint(t);
      if (line !== said) {
        said = line;
        layer.say(line);
      }
    },
    gone: (t: number) => t > dropsOut + drops.length * 0.07 + 0.6,
    close: () => layer.root.remove(),
    dispose() {
      layer.root.remove();
      confetti.mesh.dispose();
    },
  };
}
