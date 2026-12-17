import { Anton, Geist_Mono, Unbounded } from "next/font/google";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import "@/features/student-id-ocr/scan.css";
import "./website.css";

const anton = Anton({
  variable: "--font-anton",
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});
const unbounded = Unbounded({ variable: "--font-unbounded", subsets: ["latin"], display: "swap" });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], display: "swap" });

const clashDisplay = localFont({
  src: "./fonts/ClashDisplay-Variable.ttf",
  variable: "--font-clash-display",
  weight: "200 700",
  display: "swap",
});
const clashGrotesk = localFont({
  src: "./fonts/ClashGrotesk-Variable.ttf",
  variable: "--font-clash-grotesk",
  weight: "200 700",
  display: "swap",
});

export function WebsiteShell({ children }: { children: ReactNode }) {
  return (
    <div
      className={`${anton.variable} ${unbounded.variable} ${mono.variable} ${clashDisplay.variable} ${clashGrotesk.variable} sx website`}
    >
      {children}
    </div>
  );
}
