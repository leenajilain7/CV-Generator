export type RateLimitOptions = {
  limit?: number;
  windowMs?: number;
  now?: number;
};

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

const DEFAULT_LIMIT = 15;
const DEFAULT_WINDOW_MS = 60_000;
const MAX_TRACKED_KEYS = 2_000;

const requestBuckets = new Map<string, number[]>();

export function checkRateLimit(
  clientKey: string,
  options?: RateLimitOptions
): RateLimitResult {
  const limit = options?.limit ?? DEFAULT_LIMIT;
  const windowMs = options?.windowMs ?? DEFAULT_WINDOW_MS;
  const now = options?.now ?? Date.now();
  const key = (clientKey || 'anonymous').slice(0, 128);
  const cutoff = now - windowMs;

  if (requestBuckets.size > MAX_TRACKED_KEYS) {
    requestBuckets.forEach((timestamps, existingKey) => {
      const active = timestamps.filter((t) => t > cutoff);
      if (active.length === 0) {
        requestBuckets.delete(existingKey);
      } else {
        requestBuckets.set(existingKey, active);
      }
    });
  }

  const timestamps = (requestBuckets.get(key) ?? []).filter((t) => t > cutoff);
  if (timestamps.length >= limit) {
    const oldest = timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    requestBuckets.set(key, timestamps);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds
    };
  }

  timestamps.push(now);
  requestBuckets.set(key, timestamps);
  return {
    allowed: true,
    remaining: Math.max(0, limit - timestamps.length),
    retryAfterSeconds: 0
  };
}

export function resetRateLimiter(): void {
  requestBuckets.clear();
}
