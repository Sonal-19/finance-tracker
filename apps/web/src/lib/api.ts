import type { Server } from "@api";
import { treaty } from "@elysiajs/eden";

const origin =
  typeof window !== "undefined"
    ? window.location.origin
    : "http://localhost:3300";

export const client = treaty<Server>(origin, {
  fetch: { credentials: "include" },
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
    status: number;
  };
  try {
    res = (await p) as unknown as typeof res;
  } catch {
    throw new ApiError(OFFLINE_MESSAGE, 0);
  }
  if (res.error) {
    const v = res.error.value as { message?: string; data?: unknown } | string;
    const status = res.error.status ?? 0;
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

export async function callMsg<R extends { data: unknown; error: unknown }>(
  p: Promise<R>,
): Promise<{ data: Envelope<NonNullable<R["data"]>>; message: string }> {
  const res = (await p) as unknown as {
    data: { data: unknown; message: string } | null;
  };
  const data = await call(Promise.resolve(res as unknown as R));
  return { data, message: res.data?.message ?? "Done" };
}
