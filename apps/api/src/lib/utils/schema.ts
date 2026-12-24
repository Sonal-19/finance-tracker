import { t } from "elysia";

export const tEnum = <const T extends readonly string[]>(values: T) =>
  t.UnionEnum([...values] as unknown as [T[number], ...T[number][]], {
    default: undefined,
  });
