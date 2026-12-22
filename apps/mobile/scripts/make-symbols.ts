/**
 * The Android icon fonts: Material Symbols cut down to the icons the app
 * uses (the whole font is 1 MB), outlined and filled.
 *
 *   bun scripts/make-symbols.ts           rebuild (needs `brew install harfbuzz`)
 *   bun scripts/make-symbols.ts --check   fail when an icon is missing
 *
 * Icons are found in `src/lib/md-symbols.ts` and as `android: "name"` /
 * `md="name"` in the source. Writes `FtSymbols.ttf` / `FtSymbolsFilled.ttf`
 * into ft-native's Android assets (React Native and Compose both read them
 * from there) and `src/lib/symbol-codes.json` (name → character code).
 */
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

import { $, Glob } from "bun";

import { MD_SYMBOLS } from "../src/lib/md-symbols";

const root = join(import.meta.dir, "..");
const fonts = join(root, "modules/ft-native/android/src/main/assets/fonts");
const codesFile = join(root, "src/lib/symbol-codes.json");
const symbolsPkg = dirname(Bun.resolveSync("expo-symbols/package.json", root));

const all: Record<string, number> = await Bun.file(
  join(symbolsPkg, "build/android/symbols.json"),
).json();

const used = new Set<string>(["circle", ...Object.values(MD_SYMBOLS)]);
for await (const f of new Glob("src/**/*.{ts,tsx}").scan(root)) {
  const text = await Bun.file(join(root, f)).text();
  for (const m of text.matchAll(/(?:android: |md=)"([a-z0-9_]+)"/g))
    if (all[m[1]!]) used.add(m[1]!);
}
const codes = Object.fromEntries(
  [...used].sort().map((name) => {
    if (!all[name]) throw new Error(`No Material Symbol called "${name}"`);
    return [name, all[name]!];
  }),
);

if (process.argv.includes("--check")) {
  const have = await Bun.file(codesFile).json();
  const missing = Object.keys(codes).filter((n) => !(n in have));
  if (missing.length) {
    console.error(
      `Icons missing from the Android font: ${missing.join(", ")}\nRun: bun scripts/make-symbols.ts`,
    );
    process.exit(1);
  }
  process.exit(0);
}

const google = dirname(
  Bun.resolveSync(
    "@expo-google-fonts/material-symbols/package.json",
    symbolsPkg,
  ),
);
const unicodes = Object.values(codes)
  .map((c) => c.toString(16))
  .join(",");
mkdirSync(fonts, { recursive: true });
for (const [weight, out] of [
  ["400Regular", "FtSymbols"],
  ["400Regular_Filled", "FtSymbolsFilled"],
] as const) {
  const from = join(google, weight, `MaterialSymbols_${weight}.ttf`);
  const to = join(fonts, `${out}.ttf`);
  // No layout features: the ligatures (type "home", get the icon) go too.
  await $`hb-subset ${from} --unicodes=${unicodes} --layout-features= --output-file=${to}`;
  console.log(`${out}.ttf  ${(Bun.file(to).size / 1024).toFixed(0)} KB`);
}
await Bun.write(codesFile, `${JSON.stringify(codes, null, 2)}\n`);
console.log(`${Object.keys(codes).length} icons`);
