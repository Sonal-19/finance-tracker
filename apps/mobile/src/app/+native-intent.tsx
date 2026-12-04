/**
 * Incoming links before the router sees them. The share extension opens
 * `financetracker://shared-receipt` only to bring the app forward;
 * `useSharedReceipt` (`lib/share-in.ts`) then opens the right screen, so
 * here it changes nothing (or starts on Home on a cold start).
 */
export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}) {
  if (/(^|\/\/|\/)shared-receipt\b/.test(path)) return initial ? "/" : null;
  return path;
}
