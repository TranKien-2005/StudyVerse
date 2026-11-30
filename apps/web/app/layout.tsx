import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/600.css";
import "@fontsource/be-vietnam-pro/700.css";
import "@fontsource-variable/manrope";
import "./globals.css";
import "./studyverse/styles/experience.css";
import "./studyverse/features/landing/public-landing.css";

export const metadata: Metadata = {
  title: "StudyVerse — Vũ trụ học tập",
  description: "Lịch học, kế hoạch, nhóm học và bài luyện cho học sinh, sinh viên.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body><AntdRegistry>{children}</AntdRegistry></body>
    </html>
  );
}
