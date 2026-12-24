const MIN_DAYS = 5;

// `days` is each day's spending so far. A one-off like rent stays in the total but not in the daily pace.
export function monthForecast(days: number[], daysInMonth: number) {
  if (days.length < MIN_DAYS || days.length >= daysInMonth) return null;
  const spent = days.reduce((a, b) => a + b, 0);
  if (spent <= 0) return null;
  const isOneOff = (day: number) =>
    day > spent / 4 && day > (4 * (spent - day)) / (days.length - 1);
  const usual = days.filter((d) => !isOneOff(d));
  const pace = usual.length
    ? usual.reduce((a, b) => a + b, 0) / usual.length
    : 0;
  return {
    total: Math.round(spent + pace * (daysInMonth - days.length)),
    skippedOneOffs: usual.length < days.length,
  };
}
