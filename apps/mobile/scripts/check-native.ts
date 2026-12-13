/**
 * Keeps modules/ft-native honest (part of `bun run typecheck`):
 * - every `Module` class in Swift/Kotlin is registered in
 *   expo-module.config.json, and every registered one exists;
 * - every module has a typed handle in src/ (exported from index.ts);
 * - the functions match: each native function is typed in TS, and each TS
 *   function exists on every platform its module is on, unless its JSDoc
 *   says `@platform ios` or `@platform android`.
 *
 *   bun apps/mobile/scripts/check-native.ts
 */

import { basename, join, relative } from "node:path";
import { Glob } from "bun";

const ROOT = join(import.meta.dir, "../modules/ft-native");
type Platform = "ios" | "android";
type Native = { cls: string; name: string; fns: Set<string>; file: string };

const errors: string[] = [];
const rel = (f: string) => relative(ROOT, f);

async function files(pattern: string) {
  const out: string[] = [];
  for await (const f of new Glob(pattern).scan({ cwd: ROOT, absolute: true }))
    if (!f.includes("/build/")) out.push(f);
  return out.sort();
}

/** Module classes, their `Name("…")` and functions, from one platform. */
async function natives(pattern: string, classRe: RegExp, pkg: boolean) {
  const found: Native[] = [];
  for (const file of await files(pattern)) {
    const src = await Bun.file(file).text();
    const cls = classRe.exec(src)?.[1];
    if (!cls) continue;
    const name = /\bName\("(\w+)"\)/.exec(src)?.[1];
    if (!name) {
      errors.push(`${rel(file)}: ${cls} has no Name("…")`);
      continue;
    }
    const fns = new Set(
      [...src.matchAll(/\b(?:Async)?Function\("(\w+)"/g)].map((m) => m[1]!),
    );
    // A module with Events(…) is an event emitter: JS subscribes with
    // addListener. Events inside a View(…) block are the view's props.
    if (/\bEvents\(/.test(src.split(/\bView\(/)[0] ?? ""))
      fns.add("addListener");
    const fq = pkg ? `${/^package ([\w.]+)/m.exec(src)?.[1]}.${cls}` : cls;
    found.push({ cls: fq, name, fns, file });
  }
  return found;
}

const config = (await Bun.file(
  join(ROOT, "expo-module.config.json"),
).json()) as {
  apple: { modules: string[] };
  android: { modules: string[] };
};

const byPlatform: Record<Platform, Native[]> = {
  ios: await natives("ios/**/*.swift", /class (\w+): Module\b/, false),
  android: await natives(
    "android/src/main/java/**/*.kt",
    /class (\w+) : Module\(\)/,
    true,
  ),
};
const registered: Record<Platform, string[]> = {
  ios: config.apple.modules,
  android: config.android.modules,
};

for (const p of ["ios", "android"] as const) {
  const classes = new Set(byPlatform[p].map((n) => n.cls));
  for (const n of byPlatform[p])
    if (!registered[p].includes(n.cls))
      errors.push(
        `${rel(n.file)}: ${n.cls} isn't in expo-module.config.json (${p === "ios" ? "apple" : "android"}.modules)`,
      );
  for (const c of registered[p])
    if (!classes.has(c))
      errors.push(`expo-module.config.json: ${c} (${p}) has no source file`);
}

/** TS handles: JS module name → functions and their platform tags. */
const handles = new Map<
  string,
  { file: string; fns: Map<string, Platform | null> }
>();
for (const file of await files("src/*.ts")) {
  const src = await Bun.file(file).text();
  const name = /\bload<\w+>\("(\w+)"\)/.exec(src)?.[1];
  if (!name) continue;
  const body = /export type Ft\w+Module = \{([\s\S]*?)\n\};/.exec(src)?.[1];
  if (!body) {
    errors.push(`${rel(file)}: no \`export type Ft…Module = { … };\``);
    continue;
  }
  const fns = new Map<string, Platform | null>();
  // Each member with the JSDoc right above it.
  for (const m of body.matchAll(
    /((?:\s*\/\*\*[\s\S]*?\*\/)?)\s*\n {2}(\w+)\??\(/g,
  )) {
    const tag = /@platform (ios|android)/.exec(m[1] ?? "")?.[1] as
      | Platform
      | undefined;
    fns.set(m[2]!, tag ?? null);
  }
  handles.set(name, { file, fns });
}

const index = await Bun.file(join(ROOT, "index.ts")).text();
for (const { file } of handles.values()) {
  const mod = basename(file, ".ts");
  if (!index.includes(`"./src/${mod}"`))
    errors.push(`index.ts: doesn't export ./src/${mod}`);
}

const names = new Set([
  ...byPlatform.ios.map((n) => n.name),
  ...byPlatform.android.map((n) => n.name),
  ...handles.keys(),
]);
for (const name of [...names].sort()) {
  const ts = handles.get(name);
  const on = {
    ios: byPlatform.ios.find((n) => n.name === name),
    android: byPlatform.android.find((n) => n.name === name),
  };
  if (!ts) {
    errors.push(`${name}: no src/*.ts handle (load<…>("${name}"))`);
    continue;
  }
  if (!on.ios && !on.android) {
    errors.push(`${rel(ts.file)}: no native module named ${name}`);
    continue;
  }
  for (const p of ["ios", "android"] as const) {
    const native = on[p];
    if (!native) continue;
    for (const fn of native.fns)
      if (!ts.fns.has(fn))
        errors.push(
          `${rel(native.file)}: ${name}.${fn} isn't typed in ${rel(ts.file)}`,
        );
    for (const [fn, only] of ts.fns)
      if ((only === null || only === p) && !native.fns.has(fn))
        errors.push(
          `${rel(ts.file)}: ${name}.${fn} is missing on ${p} (${rel(native.file)})${only === null ? "; mark it `@platform …` if that's on purpose" : ""}`,
        );
  }
}

/**
 * Widget / share colours: every `Color("Name")` in targets/ needs a colorset
 * with real colours. apple-targets takes `{ light, dark }` (or a string) in
 * `colors`; any other shape writes an empty colorset, and SwiftUI then draws
 * that colour as nothing (a white widget in light mode, blank buttons).
 */
const TARGETS = join(import.meta.dir, "../targets");
for (const cfg of await Array.fromAsync(
  new Glob("*/expo-target.config.js").scan({ cwd: TARGETS, absolute: true }),
)) {
  const block =
    /\bcolors:\s*\{([\s\S]*?)\n\s*\},/.exec(await Bun.file(cfg).text())?.[1] ??
    "";
  for (const m of block.matchAll(/^\s*(\$?\w+): \{([^}]*)\}/gm))
    if (!/\blight:/.test(m[2] ?? ""))
      errors.push(
        `${relative(TARGETS, cfg)}: colour ${m[1]} needs { light, dark }`,
      );
}
const colours = new Map<string, string>();
for await (const f of new Glob("*/**/*.swift").scan({
  cwd: TARGETS,
  absolute: true,
}))
  for (const m of (await Bun.file(f).text()).matchAll(/\bColor\("(\w+)"\)/g))
    if (m[1]) colours.set(m[1], relative(TARGETS, f));
for (const [name, file] of colours) {
  const dir = file.split("/")[0];
  const set = Bun.file(
    join(TARGETS, `${dir}/Assets.xcassets/${name}.colorset/Contents.json`),
  );
  const ok =
    (await set.exists()) &&
    ((await set.json()) as { colors?: unknown[] }).colors?.length;
  if (!ok)
    errors.push(
      `targets/${file}: Color("${name}") has no colours (run ios:prepare after fixing expo-target.config.js)`,
    );
}

if (errors.length) {
  console.error(
    `ft-native: ${errors.length} problem(s)\n${errors.map((e) => `  ✗ ${e}`).join("\n")}`,
  );
  process.exit(1);
}
const count = (p: Platform) => byPlatform[p].length;
console.info(
  `✓ ft-native: ${handles.size} modules (${count("ios")} iOS, ${count("android")} Android) match their TS types`,
);
