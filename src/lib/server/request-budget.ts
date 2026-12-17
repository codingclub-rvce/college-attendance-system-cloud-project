import "server-only";
import { sql } from "drizzle-orm";
import type { db } from "@/lib/server/db";

export type DbExecutor = Pick<typeof db, "execute">;

export async function consumeRequestBudget(
  tx: DbExecutor,
  bucket: string,
  limit: number,
  windowSeconds: number,
) {
  const rows = await tx.execute<{ requests: number; retry_after_seconds: number }>(sql`
    INSERT INTO api_rate_limits (bucket, window_started_at, requests)
    VALUES (${bucket}, clock_timestamp(), 1)
    ON CONFLICT (bucket) DO UPDATE SET
      requests = CASE
        WHEN api_rate_limits.window_started_at <= clock_timestamp() - make_interval(secs => ${windowSeconds}) THEN 1
        ELSE LEAST(${limit + 1}, api_rate_limits.requests + 1)
      END,
      window_started_at = CASE
        WHEN api_rate_limits.window_started_at <= clock_timestamp() - make_interval(secs => ${windowSeconds}) THEN clock_timestamp()
        ELSE api_rate_limits.window_started_at
      END
    RETURNING requests,
      GREATEST(1, CEIL(EXTRACT(EPOCH FROM window_started_at + make_interval(secs => ${windowSeconds}) - clock_timestamp())))::integer AS retry_after_seconds
  `);
  const row = rows[0];
  if (!row) throw new Error("Rate limit row was not returned");
  return {
    allowed: Number(row.requests) <= limit,
    retryAfterSeconds: Number(row.retry_after_seconds),
  };
}
