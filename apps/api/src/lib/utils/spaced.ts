/** Runs at most once per `gap`. An ask that comes too early waits its turn; further ones join it. */
export function spaced(run: () => unknown, gap: number) {
  let last = -Infinity;
  let queued: ReturnType<typeof setTimeout> | undefined;
  const go = () => {
    queued = undefined;
    last = Date.now();
    run();
  };
  return {
    ask() {
      if (queued) return;
      const wait = last + gap - Date.now();
      if (wait <= 0) go();
      else queued = setTimeout(go, wait);
    },
    cancel() {
      clearTimeout(queued);
      queued = undefined;
    },
  };
}
