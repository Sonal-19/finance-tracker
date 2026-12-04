/** What a sign-in came from, worked out from its User-Agent. Good enough to
 * tell someone's phone from their laptop; not a fingerprint. */
export type DeviceKind = "desktop" | "mobile" | "tablet" | "unknown";
export type DeviceInfo = {
  /** e.g. "Chrome on macOS", "Safari on iPhone" */
  name: string;
  browser: string;
  os: string;
  kind: DeviceKind;
};

// Order matters: Edge and Opera also say "Chrome", Chrome also says "Safari".
const BROWSERS: [RegExp, string][] = [
  [/\bEdg(?:e|A|iOS)?\//, "Edge"],
  [/\bOPR\/|\bOpera\b/, "Opera"],
  [/\bSamsungBrowser\//, "Samsung Internet"],
  [/\bFirefox\/|\bFxiOS\//, "Firefox"],
  [/\bCriOS\/|\bChrome\//, "Chrome"],
  [/\bVersion\/[\d.]+.*Safari\//, "Safari"],
  [/\bcurl\//, "curl"],
];

/**
 * Headers the native app sends on every request (`apps/mobile/src/lib/api.ts`),
 * read from the installed build itself. Browsers send none of them.
 */
export const APP_HEADERS = {
  platform: "x-app-platform",
  version: "x-app-version",
  build: "x-app-build",
} as const;

export type AppInfo = {
  platform: "ios" | "android";
  version: string | null;
  build: number | null;
};

const VERSION_RE = /^\d{1,4}(\.\d{1,4}){0,3}$/;

/** The native app's platform/version/build, or null for a browser. */
export function readAppInfo(
  headers: Record<string, string | undefined>,
): AppInfo | null {
  const platform = headers[APP_HEADERS.platform];
  if (platform !== "ios" && platform !== "android") return null;
  const version = headers[APP_HEADERS.version];
  const build = Number(headers[APP_HEADERS.build]);
  return {
    platform,
    version: version && VERSION_RE.test(version) ? version : null,
    build: Number.isInteger(build) && build > 0 && build < 2e9 ? build : null,
  };
}

/** What a session came from: the app's own build info when it sent it,
 * else the User-Agent. */
export function describeDevice(
  ua: string | null | undefined,
  app?: AppInfo | null,
): DeviceInfo {
  if (app) {
    const os = app.platform === "ios" ? "iOS" : "Android";
    const name = `${os} app${app.version ? ` ${app.version}` : ""}${
      app.build ? ` (${app.build})` : ""
    }`;
    return { name, browser: "App", os, kind: "mobile" };
  }
  if (!ua)
    return { name: "Unknown device", browser: "", os: "", kind: "unknown" };

  const browser = BROWSERS.find(([re]) => re.test(ua))?.[1] ?? "";
  let os = "";
  let kind: DeviceKind = "desktop";
  if (/\biPad\b/.test(ua)) {
    os = "iPad";
    kind = "tablet";
  } else if (/\biPhone\b|\biPod\b/.test(ua)) {
    os = "iPhone";
    kind = "mobile";
  } else if (/\bAndroid\b/.test(ua)) {
    os = "Android";
    // Android tablets leave "Mobile" out of the UA.
    kind = /\bMobile\b/.test(ua) ? "mobile" : "tablet";
  } else if (/\bWindows\b/.test(ua)) os = "Windows";
  else if (/\bCrOS\b/.test(ua)) os = "ChromeOS";
  else if (/\bMac OS X\b|\bMacintosh\b/.test(ua)) os = "macOS";
  else if (/\bLinux\b/.test(ua)) os = "Linux";
  else kind = "unknown";

  const name =
    browser && os ? `${browser} on ${os}` : browser || os || "Unknown device";
  return { name, browser, os, kind };
}
