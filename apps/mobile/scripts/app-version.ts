#!/usr/bin/env bun
import { readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

type Platform = "android" | "ios";
type Version = { name: string; build: number };

const APP_DIR = join(import.meta.dir, "..");
const APP_JSON = join(APP_DIR, "app.json");
const PLAY_SA = process.env.PLAY_SERVICE_ACCOUNT ?? "";

const bold = (s: string) => `\x1b[1m${s}\x1b[0m`;
const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;
const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
const yellow = (s: string) => `\x1b[33m${s}\x1b[0m`;

function fail(message: string): never {
  console.error(`${red("✗")} ${message}`);
  process.exit(1);
}

const fmt = (v: Version) => `${v.name} ${dim(`(${v.build})`)}`;
const same = (a: Version, b: Version) =>
  a.name === b.name && a.build === b.build;
const compare = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true });

type ExpoJson = {
  expo: {
    version?: string;
    ios?: { version?: string; buildNumber?: string };
    android?: { version?: string; versionCode?: number };
  };
};

const PATTERNS: Record<Platform, { name: RegExp; build: RegExp }> = {
  ios: {
    name: /("version":\s*")([^"]*)("\s*,\s*"buildNumber")/,
    build: /("buildNumber":\s*")(\d+)(")/,
  },
  android: {
    name: /("version":\s*")([^"]*)("\s*,\s*"versionCode")/,
    build: /("versionCode":\s*)(\d+)()/,
  },
};
const TOP_VERSION = /("version":\s*")([^"]*)(")/;

function parse(src: string, key: Platform): Version | null {
  const expo = (JSON.parse(src) as ExpoJson).expo;
  if (key === "ios") {
    const name = expo.ios?.version ?? expo.version;
    const build = Number(expo.ios?.buildNumber);
    return name && Number.isInteger(build) ? { name, build } : null;
  }
  const name = expo.android?.version ?? expo.version;
  const build = expo.android?.versionCode;
  return name && Number.isInteger(build)
    ? { name, build: build as number }
    : null;
}

function read(key: Platform): Version {
  return (
    parse(readFileSync(APP_JSON, "utf8"), key) ??
    fail(`Could not find the ${key} version / build number in ${APP_JSON}`)
  );
}

function write(key: Platform, v: Version) {
  let src = readFileSync(APP_JSON, "utf8");
  const p = PATTERNS[key];
  if (!p.name.test(src) || !p.build.test(src)) {
    fail(
      `app.json: expo.${key}.version must sit right above its ${key === "ios" ? "buildNumber" : "versionCode"}`,
    );
  }
  src = src.replace(p.name, `$1${v.name}$3`).replace(p.build, `$1${v.build}$3`);
  const other = parse(src, key === "ios" ? "android" : "ios");
  const top = other && compare(other.name, v.name) > 0 ? other.name : v.name;
  src = src.replace(TOP_VERSION, `$1${top}$3`);
  JSON.parse(src);
  writeFileSync(APP_JSON, src);
}

const LABEL: Record<Platform, string> = { android: "Android", ios: "iOS" };

function git(...args: string[]): string | null {
  const r = Bun.spawnSync(["git", ...args], { cwd: APP_DIR, stderr: "ignore" });
  return r.exitCode === 0 ? r.stdout.toString() : null;
}

const FILE = () => relative(APP_DIR, APP_JSON);

function versionAt(key: Platform, rev: string): Version | null {
  const src = git("show", `${rev}:./${FILE()}`);
  if (src === null) return null;
  try {
    return parse(src, key);
  } catch {
    return null;
  }
}

function previousVersion(
  key: Platform,
): { version: Version; rev: string } | null {
  const current = read(key);
  const revs = git("log", "--format=%h", "-n", "50", "--", FILE());
  for (const rev of revs?.split("\n").filter(Boolean) ?? []) {
    const v = versionAt(key, rev);
    if (v && !same(v, current)) return { version: v, rev };
  }
  return null;
}

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const CHANGES = "patch, minor, major, build, or a version like 1.2.0";

function nextName(current: string, change: string): string {
  if (change === "build") return current;
  if (SEMVER.test(change)) return change;
  const m = current.match(SEMVER);
  if (!m)
    fail(`Current version "${current}" is not x.y.z — set one explicitly`);
  const [major, minor, patch] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (change === "major") return `${major + 1}.0.0`;
  if (change === "minor") return `${major}.${minor + 1}.0`;
  if (change === "patch") return `${major}.${minor}.${patch + 1}`;
  return fail(`Unknown change "${change}" — use ${CHANGES}`);
}

function bumped(
  label: string,
  from: Version,
  change: string,
  forcedBuild: number | null,
): Version {
  const to: Version = {
    name: nextName(from.name, change),
    build: forcedBuild ?? from.build + 1,
  };
  if (to.build <= from.build) {
    fail(
      `${label}: build ${to.build} is not above ${from.build} — use \`set\` to go backwards`,
    );
  }
  if (compare(to.name, from.name) < 0) {
    fail(
      `${label}: ${to.name} is lower than ${from.name} — use \`set\` to go backwards`,
    );
  }
  return to;
}

function playLatestCode(): number {
  let token = process.env.PLAY_ACCESS_TOKEN;
  if (!token && PLAY_SA) {
    const r = Bun.spawnSync(
      [
        "gcloud",
        "auth",
        "print-access-token",
        `--impersonate-service-account=${PLAY_SA}`,
        "--scopes=https://www.googleapis.com/auth/androidpublisher",
      ],
      { stderr: "pipe" },
    );
    token = r.exitCode === 0 ? r.stdout.toString().trim() : "";
  }
  if (!token) {
    fail(
      "No Play token (set PLAY_ACCESS_TOKEN, or PLAY_SERVICE_ACCOUNT with a gcloud login).\n" +
        "  Or pass the number yourself: bun app:version sync android <versionCode from Play Console>",
    );
  }
  const r = Bun.spawnSync(
    [join(APP_DIR, "scripts/play.sh"), "latest-version-code"],
    {
      env: { ...process.env, PLAY_ACCESS_TOKEN: token },
      stderr: "pipe",
    },
  );
  const code = Number(r.stdout.toString().trim());
  if (r.exitCode !== 0 || !Number.isInteger(code)) {
    fail(
      `scripts/play.sh latest-version-code failed: ${r.stderr.toString().trim()}`,
    );
  }
  return code;
}

const HELP = `
${bold("bun app:version")} — native app version (name) and build number, in apps/mobile/app.json

${bold("Show")}
  bun app:version [show]                   both platforms; flags uncommitted changes
  bun app:version build-number <p>         print only the build number (scripts/CI)
  bun app:version name <p>                 print only the version name (scripts/CI)

${bold("Bump")} ${dim("(name and build number move together; build +1)")}
  bun app:version <p> patch|minor|major    1.0.5 (3) → 1.0.6 (4) / 1.1.0 (4) / 2.0.0 (4)
  bun app:version <p> build                build number only: 1.0.5 (3) → 1.0.5 (4)
  bun app:version <p> 1.3.0                jump to a version (forward only), build +1
    --build <n>                            use <n> as the build number instead of +1

${bold("Fix a mistake")}
  bun app:version undo <p>                 back to the version before the last bump
                                           (uncommitted → HEAD; committed → the commit before)
  bun app:version reroll <p> <change>      undo, then bump with <change>
  bun app:version set <p> <x.y.z> [build]  set exactly; may go backwards (build kept if omitted)

${bold("Sync with the store")}
  bun app:version sync android             build number := highest versionCode on Google Play
                                           (PLAY_ACCESS_TOKEN, or PLAY_SERVICE_ACCOUNT + gcloud)
  bun app:version sync <p> <n>             build number := <n> (from Play Console /
                                           App Store Connect)

${bold("Options")}
  --dry-run                                print the change, write nothing
  -h, --help                               this text

  <p> is android, ios or all (sync, name and build-number take one platform).

${bold("Releasing")} ${dim("(.github/workflows/mobile-release.yml)")}
  Bump, commit, push, then publish a GitHub release (tag v<version>). CI builds the
  Android .aab/.apk and the iOS .ipa from app.json and attaches them to the release.
`;

function show() {
  console.info(bold("\n  App version\n"));
  for (const key of ["android", "ios"] as Platform[]) {
    const v = read(key);
    const head = versionAt(key, "HEAD");
    const note =
      head && !same(head, v)
        ? yellow(`  uncommitted, HEAD has ${head.name} (${head.build})`)
        : "";
    console.info(
      `  ${LABEL[key].padEnd(8)} ${bold(v.name)} ${dim(`(build ${v.build})`)}${note}`,
    );
  }
  console.info(
    dim("\n  bun app:version --help for bump / undo / reroll / set / sync\n"),
  );
}

function apply(
  key: Platform,
  from: Version,
  to: Version,
  dryRun: boolean,
  note = "",
) {
  if (!dryRun && !same(from, to)) {
    write(key, to);
    const written = read(key);
    if (!same(written, to)) {
      fail(
        `${LABEL[key]}: wrote ${to.name} (${to.build}) but app.json says ${written.name} (${written.build})`,
      );
    }
  }
  const mark = same(from, to) ? dim("=") : green(dryRun ? "→" : "✓");
  console.info(
    `  ${mark} ${LABEL[key].padEnd(8)} ${fmt(from)}  →  ${bold(to.name)} ${dim(`(${to.build})`)}${note ? dim(`  ${note}`) : ""}`,
  );
}

function platformsOf(target: string | undefined, single = false): Platform[] {
  if (target === "android" || target === "ios") return [target];
  if (target === "all" && !single) return ["android", "ios"];
  return fail(
    target
      ? `Unknown platform "${target}" — use android, ios${single ? "" : " or all"}`
      : `Name a platform: android, ios${single ? "" : " or all"}`,
  );
}

function wholeNumber(s: string | undefined, what: string): number {
  const n = Number(s);
  if (!s || !Number.isInteger(n) || n < 1)
    fail(`${what} needs a whole number above 0, got "${s ?? ""}"`);
  return n;
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h") || args[0] === "help") {
    console.info(HELP);
    return;
  }
  const dryRun = args.includes("--dry-run");
  const buildFlag = args.indexOf("--build");
  const forcedBuild =
    buildFlag >= 0 ? wholeNumber(args[buildFlag + 1], "--build") : null;
  const positional = args.filter(
    (a, i) => !a.startsWith("-") && (buildFlag < 0 || i !== buildFlag + 1),
  );
  const [command, a, b, c] = positional;

  if (!command || command === "show" || command === "current") return show();

  if (command === "build-number" || command === "name") {
    const [key] = platformsOf(a, true) as [Platform];
    const v = read(key);
    console.info(command === "name" ? v.name : v.build);
    return;
  }

  console.info("");
  switch (command) {
    case "undo":
    case "reroll": {
      if (command === "reroll" && !b)
        fail(
          `Say how to re-bump: bun app:version reroll ${a ?? "<p>"} <${CHANGES.replaceAll(", ", "|")}>`,
        );
      for (const key of platformsOf(a)) {
        const from = read(key);
        const prev = previousVersion(key);
        if (!prev)
          fail(
            `${LABEL[key]}: no earlier version in git history to go back to`,
          );
        const to =
          command === "undo"
            ? prev.version
            : bumped(LABEL[key], prev.version, b as string, forcedBuild);
        apply(
          key,
          from,
          to,
          dryRun,
          `base ${prev.version.name} (${prev.version.build}) from ${prev.rev}`,
        );
      }
      break;
    }
    case "set": {
      if (!b || !SEMVER.test(b))
        fail("Usage: bun app:version set <android|ios|all> <x.y.z> [build]");
      const build = c ? wholeNumber(c, "set") : forcedBuild;
      for (const key of platformsOf(a)) {
        const from = read(key);
        const to = { name: b, build: build ?? from.build };
        const backwards =
          compare(to.name, from.name) < 0 || to.build < from.build;
        apply(
          key,
          from,
          to,
          dryRun,
          backwards ? "backwards: fine before a release, not after" : "",
        );
      }
      break;
    }
    case "sync": {
      const [key] = platformsOf(a, true) as [Platform];
      if (key === "ios" && !b)
        fail(
          "iOS has no store API wired up — pass the build number: bun app:version sync ios <n>",
        );
      const store = b ? wholeNumber(b, "sync") : playLatestCode();
      const from = read(key);
      const note =
        store < from.build
          ? "store is behind the repo (unreleased bump?) — moved down to match"
          : `${key === "android" ? "Play" : "store"} has ${store}`;
      apply(key, from, { ...from, build: store }, dryRun, note);
      break;
    }
    default: {
      if (!a) fail(`Say what to change: ${CHANGES}`);
      for (const key of platformsOf(command)) {
        const from = read(key);
        apply(key, from, bumped(LABEL[key], from, a, forcedBuild), dryRun);
      }
    }
  }
  console.info(
    dryRun
      ? dim("\n  dry run — nothing was written\n")
      : dim("\n  Commit, then publish a GitHub release to build it.\n"),
  );
}

main();
