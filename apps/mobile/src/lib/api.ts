import type { Server } from "$";
import { treaty } from "@elysiajs/eden";
import * as Application from "expo-application";
import { Platform } from "react-native";

import { API_URL } from "./config";
import { currentToken, useSession } from "./session";

export const APP_HEADERS = {
  "x-app-platform": Platform.OS,
  "x-app-version": Application.nativeApplicationVersion ?? "",
  "x-app-build": Application.nativeBuildVersion ?? "",
};

export const client = treaty<Server>(API_URL, {
  headers: () => {
    const token = currentToken();
    return {
      ...APP_HEADERS,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    };
  },
  parseDate: false,
});

export const api = client.api;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly data: unknown = null,
  ) {
    super(message);
  }
  get isNetwork() {
    return this.status === 0 || this.status >= 500;
  }
}

const OFFLINE_MESSAGE = "You're offline. This needs a connection.";

type Envelope<T> = T extends { data: infer D } ? D : never;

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
    const v = res.error.value as { message?: string; data?: unknown } | string;
    const status = res.error.status ?? 0;
    if (status === 401 && currentToken()) void useSession.getState().signOut();
    const message =
      typeof v === "string" ? v : (v?.message ?? `Request failed (${status})`);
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
