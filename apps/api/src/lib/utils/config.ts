export type DeepPartial<T> = T extends object
  ? { [K in keyof T]?: DeepPartial<T[K]> }
  : T;

export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Keyed on `base`'s shape, so an older persisted row doesn't wipe newly added nested keys.
export function deepMerge<T>(base: T, override: unknown): T {
  if (!isPlainObject(base) || !isPlainObject(override)) {
    if (override === undefined) return base;
    if (isPlainObject(base) !== isPlainObject(override)) return base;
    return override as T;
  }
  if (!Object.keys(base).length) return { ...override } as T;
  const result: Record<string, unknown> = { ...base };
  for (const key of Object.keys(base)) {
    result[key] = deepMerge(base[key], override[key]);
  }
  return result as T;
}

export function applyPatch<T>(defaults: T, current: T, patch: unknown): T {
  const next: Record<string, unknown> = { ...(current as object) };
  const base = defaults as Record<string, unknown>;
  if (isPlainObject(patch))
    for (const [group, value] of Object.entries(patch)) {
      const before = next[group];
      const isMap =
        isPlainObject(base[group]) && !Object.keys(base[group]).length;
      next[group] =
        !isMap && isPlainObject(before) && isPlainObject(value)
          ? { ...before, ...value }
          : value;
    }
  return deepMerge(defaults, next);
}
