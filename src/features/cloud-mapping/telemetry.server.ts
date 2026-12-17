import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/server/db";
import { env } from "@/lib/server/env";
import { requireFacultyRead } from "@/lib/server/faculty-auth";

export interface LiveCloudTelemetry {
  measuredAt: string;
  dbStatus: "connected" | "unavailable";
  dbLatencyMs: number | null;
  postgresVersion: string | null;
  databaseSizeBytes: number | null;
  poolMax: number;
  nodeVersion: string;
  environment: string;
  uptimeSeconds: number;
  rssMb: number;
  heapUsedMb: number;
  ocrEnabled: boolean;
  counts: {
    facultyAccounts: number;
    students: number;
    courses: number;
    classSessions: number;
    openClasses: number;
    recordedAttendance: number;
    auditEvents: number;
    activeRateBuckets: number;
  };
}

export interface RecentAuditItem {
  id: string;
  occurredAt: string;
  action: string;
  actorType: string;
  subjectType: string;
}

export async function getLiveCloudTelemetry(): Promise<LiveCloudTelemetry> {
  const mem = process.memoryUsage();
  const base = {
    measuredAt: new Date().toISOString(),
    poolMax: env.DATABASE_POOL_MAX,
    nodeVersion: process.version,
    environment: env.NODE_ENV,
    uptimeSeconds: Math.round(process.uptime()),
    rssMb: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
    heapUsedMb: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
    ocrEnabled: process.env.STUDENT_ID_OCR_ENABLED === "true",
  };

  try {
    const start = performance.now();
    const rows = await db.execute<{
      pg_version: string;
      db_bytes: string;
      faculty_count: number;
      student_count: number;
      course_count: number;
      class_count: number;
      open_class_count: number;
      attendance_count: number;
      audit_count: number;
      rate_bucket_count: number;
    }>(sql`
      SELECT
        split_part(version(), ' ', 1) || ' ' || split_part(version(), ' ', 2) AS pg_version,
        pg_database_size(current_database())::text AS db_bytes,
        (SELECT count(*)::integer FROM faculty_accounts) AS faculty_count,
        (SELECT count(*)::integer FROM students WHERE archived_at IS NULL) AS student_count,
        (SELECT count(*)::integer FROM courses WHERE archived_at IS NULL) AS course_count,
        (SELECT count(*)::integer FROM class_sessions WHERE state <> 'archived') AS class_count,
        (SELECT count(*)::integer FROM class_sessions WHERE state = 'open') AS open_class_count,
        (SELECT count(*)::integer FROM attendance WHERE state = 'recorded') AS attendance_count,
        (SELECT count(*)::integer FROM audit_events) AS audit_count,
        (SELECT count(*)::integer FROM api_rate_limits) AS rate_bucket_count
    `);
    const latency = Math.round((performance.now() - start) * 10) / 10;
    const row = rows[0];
    return {
      ...base,
      dbStatus: "connected",
      dbLatencyMs: latency,
      postgresVersion: row?.pg_version ?? null,
      databaseSizeBytes: row ? Number(row.db_bytes) : null,
      counts: {
        facultyAccounts: Number(row?.faculty_count ?? 0),
        students: Number(row?.student_count ?? 0),
        courses: Number(row?.course_count ?? 0),
        classSessions: Number(row?.class_count ?? 0),
        openClasses: Number(row?.open_class_count ?? 0),
        recordedAttendance: Number(row?.attendance_count ?? 0),
        auditEvents: Number(row?.audit_count ?? 0),
        activeRateBuckets: Number(row?.rate_bucket_count ?? 0),
      },
    };
  } catch {
    return {
      ...base,
      dbStatus: "unavailable",
      dbLatencyMs: null,
      postgresVersion: null,
      databaseSizeBytes: null,
      counts: {
        facultyAccounts: 0,
        students: 0,
        courses: 0,
        classSessions: 0,
        openClasses: 0,
        recordedAttendance: 0,
        auditEvents: 0,
        activeRateBuckets: 0,
      },
    };
  }
}

export async function getRecentAuditActivity(token: string): Promise<RecentAuditItem[]> {
  await requireFacultyRead(token);
  const rows = await db.execute<{
    id: string;
    occurred_at: Date | string;
    action: string;
    actor_type: string;
    subject_type: string;
  }>(sql`
    SELECT id, occurred_at, action, actor_type, subject_type
    FROM audit_events
    ORDER BY occurred_at DESC, id DESC
    LIMIT 8
  `);
  return rows.map((row) => ({
    id: row.id,
    occurredAt: new Date(row.occurred_at).toISOString(),
    action: row.action,
    actorType: row.actor_type,
    subjectType: row.subject_type,
  }));
}
