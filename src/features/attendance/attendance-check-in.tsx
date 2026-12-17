"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import { VerificationForm } from "@/features/student-verification/verification-form";

export function AttendanceCheckIn({
  classId,
  classTitle,
  courseCode,
  room,
  isFaculty,
}: {
  classId: string;
  classTitle: string;
  courseCode?: string | null;
  room?: string | null;
  isFaculty?: boolean;
}) {
  const router = useRouter();

  return (
    <VerificationForm
      mode="attendance"
      classId={classId}
      classTitle={classTitle}
      courseCode={courseCode}
      room={room}
      onSessionExpired={() => router.refresh()}
      headerAction={
        isFaculty ? (
          <Link className="sx-secondary" href={`/faculty/classes/${classId}/attendance`}>
            <ArrowLeftIcon size={16} aria-hidden />
            Class roster
          </Link>
        ) : undefined
      }
    />
  );
}
