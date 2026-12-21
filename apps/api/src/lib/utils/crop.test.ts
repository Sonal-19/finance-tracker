import { describe, expect, test } from "bun:test";

import { type CropWord, textQuad } from "./crop";

/** Word boxes [l, t, r, b] (0–1) laid out like a payment app's receipt
 * screenshot (1080×1974): centred lines, wide in the middle. */
const centred: CropWord[] = [
  { b: [0.37, 0.095, 0.63, 0.11] }, // PAID SECURELY ON
  { b: [0.41, 0.12, 0.59, 0.155] }, // slice
  { b: [0.34, 0.235, 0.66, 0.25] }, // PAYMENT SUCCESSFUL
  { b: [0.4, 0.42, 0.6, 0.47] }, // ₹20
  { b: [0.25, 0.5, 0.75, 0.52] }, // To Ravi Kumar So Swar
  { b: [0.26, 0.535, 0.74, 0.555] }, // gpay-…@okbizaxis
  { b: [0.33, 0.605, 0.67, 0.625] }, // 06 Dec '26, 04:14 pm
  { b: [0.35, 0.7, 0.65, 0.725] }, // From slice CC
  { b: [0.44, 0.735, 0.56, 0.755] }, // xx9930
  { b: [0.31, 0.79, 0.69, 0.81] }, // UPI REF NO
  { b: [0.44, 0.9, 0.56, 0.915] }, // RuPay
  { b: [0.0, 0.925, 0.03, 0.95] }, // "sli" on the cut-off coin
  { b: [0.06, 0.935, 0.15, 0.965] }, // "slice" on the bottom-left coin
];

const tilt = (q: [number, number][], w: number, h: number) =>
  Math.abs(
    (Math.atan2((q[1]![1] - q[0]![1]) * h, (q[1]![0] - q[0]![0]) * w) * 180) /
      Math.PI,
  );

describe("textQuad", () => {
  test("a centred layout is cropped upright, not at a slant", () => {
    const q = textQuad(centred, 1080, 1974)!;
    expect(q).not.toBeNull();
    expect(tilt(q, 1080, 1974)).toBeLessThan(0.01);
  });

  test("text slanted a few degrees gets a matching tilt", () => {
    // A long narrow bill turned 5°: each line's box, rotated.
    const a = (5 * Math.PI) / 180;
    const words: CropWord[] = [];
    for (let i = 0; i < 30; i++) {
      const cx = 540 + Math.sin(a) * (i - 15) * -50;
      const cy = 987 + Math.cos(a) * (i - 15) * 50;
      // A 400 px wide line, 20 px tall, rotated by `a`, as an upright box.
      const dx = Math.cos(a) * 200 + Math.sin(a) * 10;
      const dy = Math.sin(a) * 200 + Math.cos(a) * 10;
      words.push({
        b: [
          (cx - dx) / 1080,
          (cy - dy) / 1974,
          (cx + dx) / 1080,
          (cy + dy) / 1974,
        ],
      });
    }
    const q = textQuad(words, 1080, 1974)!;
    expect(tilt(q, 1080, 1974)).toBeLessThan(8.01);
  });
});
