/**
 * Copies Santa's part table from the website
 * (`apps/web/src/components/christmas-scene/santa-parts.ts`) into the
 * app's SantaKit.swift and SantaKit.kt, between their `// ROWS:<name>` /
 * `// END ROWS` and `// COLOURS` / `// END COLOURS` markers, so all three
 * build the very same Santa. Run after changing the table:
 *
 *   bun scripts/santa-table.ts
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const source = readFileSync(
  join(root, "apps/web/src/components/christmas-scene/santa-parts.ts"),
  "utf8",
);
const native = join(root, "apps/mobile/modules/ft-native");
const targets = [
  {
    file: join(native, "ios/Christmas/SantaKit.swift"),
    colour: (name: string, hex: string) =>
      `private let ${name}: UInt32 = ${hex}`,
  },
  {
    file: join(
      native,
      "android/src/main/java/lol/u4/ft/ftnative/christmas/SantaKit.kt",
    ),
    colour: (name: string, hex: string) => `private const val ${name} = ${hex}`,
  },
];

/** The calls and comment lines between two markers, one per line. */
function rows(name: string): string[] {
  const start = source.indexOf(`// ROWS:${name}`);
  const end = source.indexOf("// END ROWS", start);
  if (start < 0 || end < 0) throw new Error(`no ROWS:${name} in the table`);
  const body = source.slice(source.indexOf("\n", start) + 1, end);
  const out: string[] = [];
  for (const m of body.matchAll(/\/\/[^\n]*|\b(P|ROD)\(([^)]*)\)/g)) {
    if (m[1] === undefined) out.push(m[0].trim());
    else {
      const args = (m[2] ?? "")
        .split(",")
        .map((a) => a.trim())
        .filter(Boolean);
      out.push(`${m[1]}(${args.join(", ")})`);
    }
  }
  return out;
}

const colours = [...source.matchAll(/const (S_[A-Z]+) = (0x[0-9a-f]+);/g)];

/** Replaces what is between two marker lines, keeping their indent. */
function fill(text: string, open: string, close: string, lines: string[]) {
  const a = text.indexOf(open);
  const b = text.indexOf(close, a);
  if (a < 0 || b < 0) throw new Error(`no ${open} … ${close}`);
  const lineStart = text.lastIndexOf("\n", a) + 1;
  const indent = text.slice(lineStart, a);
  const from = text.indexOf("\n", a) + 1;
  const to = text.lastIndexOf("\n", b) + 1;
  return (
    text.slice(0, from) +
    lines.map((l) => `${indent}${l}\n`).join("") +
    text.slice(to)
  );
}

for (const t of targets) {
  let text = readFileSync(t.file, "utf8");
  text = fill(text, "// ROWS:SANTA", "// END ROWS", rows("SANTA"));
  text = fill(text, "// ROWS:DEER", "// END ROWS", rows("DEER"));
  text = fill(
    text,
    "// COLOURS",
    "// END COLOURS",
    colours.map((c) => t.colour(c[1] ?? "", c[2] ?? "")),
  );
  writeFileSync(t.file, text);
  process.stdout.write(`${t.file}\n`);
}
