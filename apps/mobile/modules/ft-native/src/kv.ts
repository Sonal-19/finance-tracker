import { load } from "./load";

export type FtKvModule = {
  get(key: string): string | null;
  getAsync(key: string): Promise<string | null>;
  set(key: string, value: string): void;
  remove(key: string): void;
};

export const FtKv = load<FtKvModule>("FtKv");
