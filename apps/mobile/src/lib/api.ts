import { treaty } from "@elysiajs/eden";
import * as Application from "expo-application";
import { Platform } from "react-native";
import type { Server } from "$";
import { API_URL } from "./config";
import { currentToken, useSession } from "./session";

/**
 * Which build this is, read from the installed app itself (iOS
 * CFBundleShortVersionString + CFBundleVersion, Android versionName +
 * versionCode), so it can't drift from what shipped. The API records it on
 * the session (`readAppInfo`), and its presence makes login/register return
 * the token in the body.
 */
export const APP_HEADERS = {
  "x-app-platform": Platform.OS,
  "x-app-version": Application.nativeApplicationVersion ?? "",
  "x-app-build": Application.nativeBuildVersion ?? "",
};

/** Same Eden client as the web, but with a Bearer token from the Keychain
 * instead of the httpOnly cookie. */
export const client = treaty<Server>(API_URL, {
  headers: () => {
    const token = currentToken();
    return {
      ...APP_HEADERS,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    };
  },
  // Keep "2026-09-27" date-only values as strings (no UTC Date shifting).
  parseDate: false,
});

export const api = client.api;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** The envelope's `data` on an error (e.g. the saved row on a 409). */
    readonly data: unknown = null,
  ) {
    super(message);
  }
  /** No usable answer: worth trying again later, not a refusal. */
  get isNetwork() {
    return this.status === 0 || this.status >= 500;
  }
}

const OFFLINE_MESSAGE = "You're offline. This needs a connection.";

type Envelope<T> = T extends { data: infer D } ? D : never;

/**
 * Unwraps an Eden call: throws ApiError on non-2xx (with the server's
 * message) and returns the `data` of the `{ success, message, data }`
 * envelope. A 401 means the token was revoked or expired: sign out.
 */
export async function call<R extends { data: unknown; error: unknown }>(
  p: Promise<R>,
): Promise<Envelope<NonNullable<R["data"]>>> {
  let res: {
    data: { data: unknown } | null;
    error: { status: number; value: unknown } | null;
  };
  try {
    res = (await p) as unknown as typeof res;
  } catch {
    throw new ApiError(OFFLINE_MESSAGE, 0);
  }
  if (res.error) {
    const v = res.error.value as
      | { message?: string; summary?: string; data?: unknown }
      | string;
    const status = res.error.status ?? 0;
    if (status === 401 && currentToken()) void useSession.getState().signOut();
    const message =
      typeof v === "string"
        ? v
        : (v?.message ?? v?.summary ?? `Request failed (${status})`);
    throw new ApiError(
      status === 0
        ? OFFLINE_MESSAGE
        : status >= 502 && typeof v !== "object"
          ? "Can't reach the server right now. Try again in a moment."
          : message,
      status,
      typeof v === "object" ? v?.data : null,
    );
  }
  return (res.data?.data ?? null) as Envelope<NonNullable<R["data"]>>;
}
