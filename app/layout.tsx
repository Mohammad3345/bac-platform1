import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "منصة البكالوريا | الصف الثاني الثانوي",
  description:
    "منصة تعليمية متكاملة لطلاب الصف الثاني الثانوي في مصر (نظام البكالوريا): دروس، اختبارات، دفتر أخطاء، ومساعد ذكي.",
  applicationName: "منصة البكالوريا",
  authors: [{ name: "منصة البكالوريا" }],
  keywords: ["البكالوريا", "الصف الثاني الثانوي", "مصر", "دروس", "اختبارات"],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1d6ff0",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
