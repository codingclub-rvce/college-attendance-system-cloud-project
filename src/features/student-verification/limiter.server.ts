import "server-only";
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/lib/server/db";

export const STUDENT_VERIFY_LIMIT = 600;
export const STUDENT_VERIFY_WINDOW_SECONDS = 60;

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds?: number;
}

export interface SharedRateLimiter {
  checkLimit(key: string): Promise<RateLimitResult>;
}

const postgresLimiter: SharedRateLimiter = {
  async checkLimit(key) {
    const bucket = createHash("sha256").update(`student-verification:${key}`).digest("hex");
    const rows = await db.execute<{ requests: number; retry_after_seconds: number }>(sql`
      INSERT INTO api_rate_limits (bucket, window_started_at, requests)
      VALUES (${bucket}, clock_timestamp(), 1)
      ON CONFLICT (bucket) DO UPDATE SET
        requests = CASE
          WHEN api_rate_limits.window_started_at <= clock_timestamp() - make_interval(secs => ${STUDENT_VERIFY_WINDOW_SECONDS}) THEN 1
          ELSE LEAST(${STUDENT_VERIFY_LIMIT + 1}, api_rate_limits.requests + 1)
        END,
        window_started_at = CASE
          WHEN api_rate_limits.window_started_at <= clock_timestamp() - make_interval(secs => ${STUDENT_VERIFY_WINDOW_SECONDS}) THEN clock_timestamp()
          ELSE api_rate_limits.window_started_at
        END
      RETURNING requests,
        GREATEST(1, CEIL(EXTRACT(EPOCH FROM window_started_at + make_interval(secs => ${STUDENT_VERIFY_WINDOW_SECONDS}) - clock_timestamp())))::integer AS retry_after_seconds
    `);
    const row = rows[0];
    if (!row) throw new Error("Student verification rate-limit row was not returned");
    return {
      allowed: Number(row.requests) <= STUDENT_VERIFY_LIMIT,
      retryAfterSeconds: Number(row.retry_after_seconds),
    };
  },
};

let configuredLimiter: SharedRateLimiter | null | undefined;

export function setSharedRateLimiter(limiter: SharedRateLimiter | null) {
  configuredLimiter = limiter;
}

export function getSharedRateLimiter(): SharedRateLimiter | null {
  return configuredLimiter === undefined ? postgresLimiter : configuredLimiter;
}
