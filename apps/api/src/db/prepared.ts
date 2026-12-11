import { type Column, type SQL, sql } from "drizzle-orm";

/** A named parameter of a prepared statement. */
export const p = (name: string) => sql.placeholder(name);

/** `column = any($name)`: a list as one parameter, so the query stays prepared (an empty list matches nothing). */
export const anyOf = (
  column: Column | SQL,
  name: string,
  type: "int" | "text" = "int",
) => sql`${column} = any(${p(name)}::${sql.raw(type)}[])`;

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
