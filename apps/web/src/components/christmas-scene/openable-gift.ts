import * as THREE from "three";

import { clamp01, outBack } from "./ease";
import type { GiftView } from "./gift-play";
import { rand } from "./models";

export function giftLayer() {
  const root = document.createElement("div");
  root.setAttribute("aria-hidden", "true");
  Object.assign(root.style, {
    position: "fixed",
    inset: "0",
    overflow: "hidden",
    pointerEvents: "none",
    zIndex: "61",
  });
  const hint = document.createElement("div");
  Object.assign(hint.style, {
    position: "absolute",
    left: "50%",
    bottom: "clamp(200px, 37vh, 380px)",
    transform: "translate(-50%, 12px)",
    padding: "8px 18px",
    borderRadius: "999px",
    background: "#b71c1c",
    color: "#fff",
    fontSize: "15px",
    lineHeight: "1.4",
    fontWeight: "600",
    whiteSpace: "nowrap",
    boxShadow: "0 6px 20px rgba(0,0,0,0.25)",
    opacity: "0",
    transition: "opacity 300ms ease, transform 300ms ease",
  });
  root.appendChild(hint);
  document.body.appendChild(root);
  return {
    root,
    button(onOpen: () => void) {
      const b = document.createElement("button");
      b.type = "button";
      b.tabIndex = -1;
      b.dataset.festiveGift = "";
      Object.assign(b.style, {
        position: "absolute",
        left: "0",
        top: "0",
        padding: "0",
        border: "0",
        background: "transparent",
        cursor: "pointer",
        pointerEvents: "auto",
        display: "none",
        touchAction: "manipulation",
        webkitTapHighlightColor: "transparent",
      });
      b.addEventListener("click", onOpen);
      root.appendChild(b);
      return b;
    },
    say(text: string | null) {
      if (text) hint.textContent = text;
      hint.style.opacity = text ? "1" : "0";
      hint.style.transform = `translate(-50%, ${text ? 0 : 12}px)`;
    },
  };
}

export class OpenableGift {
  openedAt = Number.POSITIVE_INFINITY;
  private lid: THREE.Object3D;
  private lidY: number;
  private toss = rand(0, 1) < 0.5 ? -1 : 1;
  private button: HTMLButtonElement;
  private at = new THREE.Vector3();

  constructor(
    readonly obj: THREE.Object3D,
    private surprise: THREE.Object3D,
    layer: ReturnType<typeof giftLayer>,
    onOpen: (gift: OpenableGift) => void,
  ) {
    this.lid = obj.getObjectByName("lid") as THREE.Object3D;
    this.lidY = this.lid.position.y;
    surprise.visible = false;
    obj.add(surprise);
    this.button = layer.button(() => {
      if (!this.opened) onOpen(this);
    });
  }

  get opened() {
    return this.openedAt !== Number.POSITIVE_INFINITY;
  }

  update(t: number) {
    const p = t - this.openedAt;
    if (!(p >= 0)) return;
    const lid = this.lid;
    const surprise = this.surprise;
    const toss = this.toss;
    lid.visible = p < 0.9;
    lid.position.set(toss * p * 3.2, this.lidY + p * 7 - p * p * 7, p * 0.8);
    lid.rotation.set(p * 4, 0, -toss * p * 7);
    lid.scale.setScalar(Math.max(0.001, 1 - clamp01((p - 0.5) / 0.4)));
    surprise.visible = true;
    const up = outBack(p / 0.6, 1.8);
    surprise.position.y = this.lidY + up * 1.55 + Math.sin(p * 2.6) * 0.08;
    surprise.rotation.y = p * 2.4;
    surprise.scale.setScalar(Math.max(0.001, up) * 1.25);
  }

  track({ camera, w, h }: GiftView, reachable: boolean) {
    const s = this.button.style;
    if (!reachable || this.opened) {
      s.display = "none";
      return;
    }
    const at = this.at.copy(this.obj.position);
    const dist = camera.position.z - at.z;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const perUnit = h / (2 * tan * dist);
    const size = Math.max(52, 2 * this.obj.scale.x * perUnit * 1.15);
    at.project(camera);
    const x = ((at.x + 1) / 2) * w - size / 2;
    const y = ((1 - at.y) / 2) * h - size / 2;
    s.display = "block";
    s.width = s.height = `${size}px`;
    s.transform = `translate(${x}px, ${y}px)`;
  }
}
