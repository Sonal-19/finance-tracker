import { describeDevice, type DeviceKind } from "$/lib/utils/device";
import { addDays, today } from "$/lib/utils/period";

import {
  liveDevicesQuery,
  sessionStatsQuery,
  signinsPerDayQuery,
  signupsPerDayQuery,
  splitCountQuery,
  txnStatsQuery,
  userStatsQuery,
} from "./admin-queries";

const SIGNUP_DAYS = 30;

function tally(values: string[], top = 5) {
  const by = new Map<string, number>();
  for (const v of values)
    by.set(v || "Unknown", (by.get(v || "Unknown") ?? 0) + 1);
  const sorted = [...by].sort((a, b) => b[1] - a[1]);
  const rows = sorted.slice(0, top).map(([key, n]) => ({ key, n }));
  const rest = sorted.slice(top).reduce((n, [, c]) => n + c, 0);
  if (rest) rows.push({ key: "Other", n: rest });
  return rows;
}

export async function adminOverview() {
  const now = new Date();
  const end = today();
  const from = addDays(end, -(SIGNUP_DAYS - 1));
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);

  const [[users], [sessions], [txns], [splits], perDay, live, signinsPerDay] =
    await Promise.all([
      userStatsQuery.execute({
        today: end,
        weekStart: addDays(end, -6),
        from,
      }),
      sessionStatsQuery.execute(),
      txnStatsQuery.execute({ weekAgo }),
      splitCountQuery.execute(),
      signupsPerDayQuery.execute({ from }),
      liveDevicesQuery.execute(),
      signinsPerDayQuery.execute({ from }),
    ]);

  const byDay = new Map(perDay.map((r) => [r.date, r.count]));
  const signinsByDay = new Map(signinsPerDay.map((r) => [r.date, r.count]));
  const signups = Array.from({ length: SIGNUP_DAYS }, (_, i) => {
    const date = addDays(from, i);
    return {
      date,
      count: byDay.get(date) ?? 0,
      signins: signinsByDay.get(date) ?? 0,
    };
  });

  const devices = live.map((r) =>
    describeDevice(r.details?.userAgent, r.details?.app),
  );
  const kinds: Record<DeviceKind, number> = {
    desktop: 0,
    mobile: 0,
    tablet: 0,
    unknown: 0,
  };
  for (const d of devices) kinds[d.kind]++;

  return {
    users: users!,
    sessions: sessions!,
    transactions: txns!,
    splits: splits!.total,
    signups,
    devices: {
      kinds,
      browsers: tally(devices.map((d) => d.browser)),
      os: tally(devices.map((d) => d.os)),
    },
  };
}
