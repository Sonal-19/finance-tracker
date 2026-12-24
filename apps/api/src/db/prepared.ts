import {
  type Column,
  getColumns,
  Param,
  type SQL,
  sql,
  type Table,
} from "drizzle-orm";

export const p = (name: string) => sql.placeholder(name);

export const arrayLiteral = (values: readonly (number | string)[]) =>
  `{${values
    .map((v) =>
      typeof v === "number" ? String(v) : `"${v.replace(/[\\"]/g, "\\$&")}"`,
    )
    .join(",")}}`;

const asArrayLiteral = {
  mapToDriverValue: (v: unknown) =>
    Array.isArray(v) ? arrayLiteral(v as (number | string)[]) : v,
};

export const anyOf = (
  column: Column | SQL,
  name: string,
  type: "int" | "text" = "int",
) =>
  sql`${column} = any(${new Param(p(name), asArrayLiteral)}::${sql.raw(type)}[])`;

export const param = <T>(name: string) => p(name) as unknown as T;

export function variants<K extends string, Q>(build: (shape: K) => Q) {
  const made = new Map<K, Q>();
  return (shape: K) => {
    let q = made.get(shape);
    if (!q) {
      q = build(shape);
      made.set(shape, q);
    }
    return q;
  };
}

export function clientColumns<T extends Table>(table: T) {
  const {
    userId: _u,
    createdAt: _c,
    ...rest
  } = getColumns(table) as Record<string, Column>;
  return rest as Omit<T["_"]["columns"], "userId" | "createdAt">;
}

export function omitOwner<R extends { userId: number; createdAt: Date }>(
  row: R,
) {
  const { userId: _u, createdAt: _c, ...rest } = row;
  return rest;
}
