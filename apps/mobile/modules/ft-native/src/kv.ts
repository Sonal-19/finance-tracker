import { load } from "./load";

/** ios/Kv, android/…/kv. The app's key-value store; use `lib/kv.ts`. */
export type FtKvModule = {
  get(key: string): string | null;
  /** Same as `get`, read off the JS thread. */
  getAsync(key: string): Promise<string | null>;
  /** Written in call order, off the JS thread; a later `get` sees it. */
  set(key: string, value: string): void;
  remove(key: string): void;
};

export const FtKv = load<FtKvModule>("FtKv");
