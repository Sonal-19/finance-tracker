type Entry = { id: number; close: () => void };

const stack: Entry[] = [];
let depth = 0;
let ignorePops = 0;
let nextId = 1;
let trimTimer: ReturnType<typeof setTimeout> | null = null;

const isOurs = () =>
  !!(window.history.state as { __sheet?: boolean } | null)?.__sheet;

if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    if (ignorePops > 0) {
      ignorePops--;
      return;
    }
    depth = Math.max(0, depth - 1);
    stack.pop()?.close();
  });
}

function scheduleTrim() {
  if (trimTimer) clearTimeout(trimTimer);
  trimTimer = setTimeout(() => {
    trimTimer = null;
    const extra = depth - stack.length;
    if (extra <= 0) return;
    if (!isOurs()) {
      depth = stack.length;
      return;
    }
    ignorePops++;
    depth -= extra;
    window.history.go(-extra);
  }, 30);
}

export function pushBackHandler(close: () => void) {
  const entry: Entry = { id: nextId++, close };
  const canReuseClosedSheetEntry = depth > stack.length && isOurs();
  if (!canReuseClosedSheetEntry) {
    window.history.pushState({ ...window.history.state, __sheet: true }, "");
    depth++;
  }
  stack.push(entry);

  return () => {
    const i = stack.findIndex((e) => e.id === entry.id);
    if (i === -1) return;
    stack.splice(i, 1);
    scheduleTrim();
  };
}
