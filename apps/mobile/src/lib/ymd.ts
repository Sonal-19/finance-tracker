/**
 * Date-only `yyyy-MM-dd` strings (the API's dates) ↔ the device's local
 * Date pickers. Noon, so a timezone shift never moves the day.
 */
export const toYmd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const fromYmd = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y ?? 2000, (m ?? 1) - 1, d ?? 1, 12);
};
