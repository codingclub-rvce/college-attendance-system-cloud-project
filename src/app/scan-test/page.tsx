import type { Metadata, Viewport } from "next";
import { Anton, Geist_Mono, Unbounded } from "next/font/google";
import { notFound } from "next/navigation";
import { StandaloneScanTest } from "@/features/student-id-ocr/scan-test";

// Anton (as on the recruitment site) for tall labels and IDs, Unbounded for wide display text,
// Geist Mono for the prompt line and small print.
// Self-hosted by next/font at build time; no request to Google from the browser.
const anton = Anton({
  variable: "--font-anton",
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});
// Very wide and heavy, for the title, names and numbers.
const unbounded = Unbounded({
  variable: "--font-unbounded",
  subsets: ["latin"],
  display: "swap",
});
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Student ID scan | RVCE Attendance",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0b" },
    { media: "(prefers-color-scheme: light)", color: "#e7e7e9" },
  ],
};

export const dynamic = "force-dynamic";

export default function ScanTestPage() {
  if (process.env.NODE_ENV === "production" || process.env.STUDENT_ID_OCR_ENABLED !== "true")
    notFound();
  return (
    <div className={`${anton.variable} ${unbounded.variable} ${geistMono.variable}`}>
      <StandaloneScanTest />
    </div>
  );
}
