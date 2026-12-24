import { join } from "node:path";

const MAX = 300;
const root = join(import.meta.dir, "..");
const listFile = join(import.meta.dir, "large-files.json");

// Tables, generated code and tests are long without being complex.
const EXEMPT = /\.gen\.ts$|\.test\.tsx?$|\/db\/(relations|schema|seed)\b/;

const known: Record<string, number> = await Bun.file(listFile).json();
const tracked = Bun.spawnSync(
  ["git", "ls-files", "-co", "--exclude-standard", "apps/*.ts", "apps/*.tsx"],
  { cwd: root },
)
  .stdout.toString()
  .split("\n")
  .filter((f) => f.includes("/src/") && !EXEMPT.test(f));

const large: Record<string, number> = {};
for (const path of tracked.sort()) {
  const file = Bun.file(join(root, path));
  if (!(await file.exists())) continue;
  const lines = (await file.text()).trimEnd().split("\n").length;
  if (lines > MAX) large[path] = lines;
}

const problems = Object.entries(large)
  .filter(([path, lines]) => lines > (known[path] ?? MAX))
  .map(
    ([path, lines]) =>
      `${path}: ${lines} lines (limit ${known[path] ?? MAX}). Split it by section, hook or query; don't raise the limit.`,
  );
const docs = Bun.spawnSync(
  ["git", "ls-files", "-co", "--exclude-standard", "*.md"],
  { cwd: root },
)
  .stdout.toString()
  .split("\n")
  .filter((f) => f && f !== "CLAUDE.md");
for (const path of docs)
  if (await Bun.file(join(root, path)).exists())
    problems.push(`${path}: CLAUDE.md is the only .md file here.`);

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}

// Shrunk files get their new, lower limit, so they can't grow back.
const next = Object.fromEntries(
  Object.entries(large).map(([p, n]) => [p, Math.min(n, known[p] ?? n)]),
);
if (!process.env.CI && JSON.stringify(next) !== JSON.stringify(known))
  await Bun.write(listFile, `${JSON.stringify(next, null, 2)}\n`);
console.info(
  `✓ ${tracked.length} files: none grew past ${MAX} lines (${Object.keys(large).length} older ones still to split)`,
);
