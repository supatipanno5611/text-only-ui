import type { CSSProperties, ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { copy } from "@/content/copy";
import { config } from "@/content/config";
import "./globals.css";

export const metadata: Metadata = {
  title: copy.meta.title,
  description: copy.meta.description,
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

// content/config.ts 값을 CSS 변수로 내려보낸다
const vars = {
  "--font-family": config.font.family,
  "--font-weight": config.font.weight,
  "--past-opacity": config.fade.pastOpacity,
  "--fade-ms": `${config.fade.durationMs}ms`,
  "--paging-past": config.paging.pastOpacity,
  "--paging-hidden": config.paging.hiddenOpacity,
  "--paging-controls": config.paging.controlsHeight,
  "--paging-flip-ms": `${config.paging.flipMs}ms`,
} as CSSProperties;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" style={vars}>
      <body>{children}</body>
    </html>
  );
}
