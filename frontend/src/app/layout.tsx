import type { Metadata } from "next";
import "./globals.css";
import Providers from "./providers";

export const metadata: Metadata = {
  title: {
    default: "Travel Planner — Lập kế hoạch du lịch & chia sẻ hành trình",
    template: "%s | Travel Planner",
  },
  description:
    "Nền tảng lập kế hoạch du lịch nhóm, tối ưu lộ trình bản đồ 34 tỉnh thành và chia chi phí minh bạch.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full flex flex-col antialiased bg-bloom-page text-[#1F1A24] font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
