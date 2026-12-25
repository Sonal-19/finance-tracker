export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
export const outBack = (x: number, k = 1.5) => {
  const t = clamp01(x) - 1;
  return 1 + (k + 1) * t * t * t + k * t * t;
};
export const inBack = (x: number, k = 1.4) => {
  const t = clamp01(x);
  return (k + 1) * t * t * t - k * t * t;
};
