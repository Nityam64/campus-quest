import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CampusQuest — Gamified Learning Platform",
  description: "Auditable XP ledger, daily micro-quizzes, level-matched leagues, and team battles.",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FAF9F6",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FAF9F6] text-zinc-900 font-sans antialiased">{children}</body>
    </html>
  );
}
