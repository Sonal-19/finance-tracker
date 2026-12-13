import {
  type Column,
  getColumns,
  Param,
  type SQL,
  sql,
  type Table,
} from "drizzle-orm";

/** A named parameter of a prepared statement. */
export const p = (name: string) => sql.placeholder(name);

/** A list in Postgres's array text form, `{1,2}` / `{"a","b"}`. */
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

/**
 * `column = any($name)`: a list as one parameter, so the query stays
 * prepared (an empty list matches nothing). The list is sent as its array
 * text form: Bun.SQL can't encode a JS array as an `int[]` / `text[]`
 * parameter ("insufficient data left in message").
 */
export const anyOf = (
  column: Column | SQL,
  name: string,
  type: "int" | "text" = "int",
) =>
  sql`${column} = any(${new Param(p(name), asArrayLiteral)}::${sql.raw(type)}[])`;

/** A placeholder where Drizzle's types expect a plain value (insert values, `set`). */
export const param = <T>(name: string) => p(name) as unknown as T;

/** One prepared statement per shape of an optional filter, built on first use. */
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

/**
 * A table's columns minus the owner (`userId`) and `createdAt`: what a
 * create/update hands back to the client, which already knows who it is.
 * Use with `.returning(clientColumns(T))`.
 */
export function clientColumns<T extends Table>(table: T) {
  const {
    userId: _u,
    createdAt: _c,
    ...rest
  } = getColumns(table) as Record<string, Column>;
  return rest as Omit<T["_"]["columns"], "userId" | "createdAt">;
}

/** A fetched row without `userId` / `createdAt` (see `clientColumns`). */
export function omitOwner<R extends { userId: number; createdAt: Date }>(
  row: R,
) {
  const { userId: _u, createdAt: _c, ...rest } = row;
  return rest;
}
