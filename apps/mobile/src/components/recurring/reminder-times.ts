export type Reminder = "default" | "custom" | "off";

export const DAYS = [0, 1, 2, 3, 5, 7, 10, 14, 30];

export const dayLabel = (d: number) =>
  d === 0 ? "On the day" : d === 1 ? "1 day before" : `${d} days before`;

export const hhmm = (d: Date) =>
  `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

export const atTime = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  const d = new Date();
  d.setHours(h ?? 9, m ?? 0, 0, 0);
  return d;
};
