import type { Metadata } from "next";
import { VerificationForm } from "@/features/student-verification/verification-form";

export const metadata: Metadata = {
  title: "Student Timetable & ID Check · RVCE Attendance",
  description:
    "Verify RVCE student enrollment and inspect weekly class schedules via college ID card barcode, OCR, or USN.",
};

export default function VerifyStudentPage() {
  return <VerificationForm mode="verify" />;
}
