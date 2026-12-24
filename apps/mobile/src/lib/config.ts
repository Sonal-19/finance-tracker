export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ??
  (__DEV__ ? "http://localhost:4300" : "https://spentowl.com");

export const SITE_URL = "https://spentowl.com";
