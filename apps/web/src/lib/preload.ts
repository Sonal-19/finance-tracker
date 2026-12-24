export function preloadWhenIdle(load: () => Promise<unknown>) {
  const run = () => void load().catch(() => {});
  if (window.requestIdleCallback) {
    const id = window.requestIdleCallback(run, { timeout: 5000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(run, 2000);
  return () => clearTimeout(id);
}
