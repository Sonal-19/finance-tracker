type Bucket = { count: number; resetAt: number };

class RateLimitService {
  #buckets = new Map<string, Bucket>();

  constructor() {
    const timer = setInterval(() => this.#sweep(), 10 * 60 * 1000);
    (timer as { unref?: () => void }).unref?.();
  }

  hit(key: string, limit: number, windowMs: number): boolean {
    const now = Date.now();
    const b = this.#buckets.get(key);
    if (!b || b.resetAt < now) {
      this.#buckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    b.count += 1;
    return b.count <= limit;
  }

  isOver(key: string, limit: number): boolean {
    const b = this.#buckets.get(key);
    return !!b && b.resetAt >= Date.now() && b.count >= limit;
  }

  reset(key: string) {
    this.#buckets.delete(key);
  }

  #sweep() {
    const now = Date.now();
    for (const [k, b] of this.#buckets)
      if (b.resetAt < now) this.#buckets.delete(k);
  }
}

export const rateLimitService = new RateLimitService();

export function clientIp(
  request: Request,
  server?: { requestIP?: (r: Request) => { address: string } | null } | null,
) {
  // X-Real-IP is set by our nginx. Never use X-Forwarded-For: the client writes it and could skip the limits.
  return (
    request.headers.get("x-real-ip") ||
    server?.requestIP?.(request)?.address ||
    "unknown"
  );
}
