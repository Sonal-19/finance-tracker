/**
 * Where the API lives. The Simulator reaches the Mac's localhost directly;
 * a phone needs `EXPO_PUBLIC_API_URL` (e.g. http://<mac-ip>:4300) in dev.
 * Release builds always talk to production.
 */
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ??
  (__DEV__ ? "http://localhost:4300" : "https://spentowl.com");

/** The public website (privacy policy, support): always production. */
export const SITE_URL = "https://spentowl.com";
