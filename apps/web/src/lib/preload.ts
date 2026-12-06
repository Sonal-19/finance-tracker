/**
 * Fetches a lazy chunk once the browser is idle (or after 2 s where there
 * is no `requestIdleCallback`, e.g. older Safari), so the first tap that
 * needs it doesn't wait. Returns a cleanup for `useEffect`.
 */
export function preloadWhenIdle(load: () => Promise<unknown>) {
  const run = () => void load().catch(() => {});
  if (window.requestIdleCallback) {
    const id = window.requestIdleCallback(run, { timeout: 5000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(run, 2000);
  return () => clearTimeout(id);
}
