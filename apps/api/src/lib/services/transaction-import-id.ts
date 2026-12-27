import { createHash } from "node:crypto";

import type { ImportRow } from "$/lib/validations/import-validations";

export const text = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

// Stable per line, so importing the same statement twice adds nothing. Lines
// without a bank reference are told apart by how often they repeat.
export function clientIdOf(userId: number, row: ImportRow, repeat: number) {
  const key = row.ref
    ? `ref|${row.ref}`
    : `${row.date}|${row.type}|${row.amount}|${text(row.description)}|${repeat}`;
  const h = createHash("sha256").update(`${userId}|${key}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
