import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RVCE Attendance | College Attendance System",
  description:
    "Weekly class scheduling, Student ID barcode and OCR scanning, and student timetables for RV College of Engineering.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
