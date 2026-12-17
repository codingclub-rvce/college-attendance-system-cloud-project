import "server-only";
import { createHash } from "node:crypto";

export function generateEditToken(session: {
  id: string;
  title: string;
  courseCode: string | null;
  room: string | null;
  startsAt: Date;
  endsAt: Date;
  attendanceOpensAt: Date;
  attendanceClosesAt: Date;
  state: string;
  createdAt: Date;
  updatedAt: Date;
}): string {
  const canonical = JSON.stringify([
    session.id,
    session.title,
    session.courseCode ?? null,
    session.room ?? null,
    session.startsAt.toISOString(),
    session.endsAt.toISOString(),
    session.attendanceOpensAt.toISOString(),
    session.attendanceClosesAt.toISOString(),
    session.state,
    session.createdAt.toISOString(),
    session.updatedAt.toISOString(),
  ]);
  return `cls_v1_${createHash("sha256").update(canonical).digest("base64url")}`;
}
