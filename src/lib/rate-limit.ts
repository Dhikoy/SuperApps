// globalThis: route yang berbeda harus memakai hitungan yang sama
const store = globalThis as unknown as { __rateBuckets?: Map<string, { count: number; resetAt: number }> };
const buckets = (store.__rateBuckets ??= new Map());

const MAX_BUCKETS = 5_000;

export function checkRateLimit(key: string, limit = 10, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = buckets.get(key);

  if (!entry || now > entry.resetAt) {
    // Kunci bisa berisi ketikan pengunjung (User ID), jadi yang kedaluwarsa dibuang supaya memori tidak penuh
    if (buckets.size >= MAX_BUCKETS) {
      for (const [k, b] of buckets) if (now > b.resetAt) buckets.delete(k);
    }
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }

  if (entry.count >= limit) return false;
  entry.count++;
  return true;
}

export function clearRateLimit(key: string) {
  buckets.delete(key);
}

/** Batalkan satu hitungan checkRateLimit (percobaannya ternyata sah). */
export function releaseRateLimit(key: string) {
  const entry = buckets.get(key);
  if (entry && entry.count > 0) entry.count--;
}

/** Password salah per akun, dari jaringan mana pun: 10 kali per 15 menit. */
export const LOGIN_USER_LIMIT = { max: 10, windowMs: 15 * 60_000 };
export const loginUserKey = (userId: string) => `login-user:${userId}`;

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() ?? "unknown";
  return request.headers.get("x-real-ip") ?? "unknown";
}
