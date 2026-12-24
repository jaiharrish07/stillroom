import type { Metadata, Viewport } from "next";
import { Karla } from "next/font/google";
import localFont from "next/font/local";
import { THEME_SCRIPT } from "@/state/theme";
import "./globals.css";

const karla = Karla({ variable: "--font-karla", subsets: ["latin"] });
// Latin only: see fonts/README.md.
const gowun = localFont({
  variable: "--font-gowun", fallback: ["Georgia", "serif"], adjustFontFallback: false,
  src: [{ path: "./fonts/gowun-batang-400.woff2", weight: "400" }, { path: "./fonts/gowun-batang-700.woff2", weight: "700" }],
});
const gaegu = localFont({
  variable: "--font-gaegu", fallback: ["Segoe Print", "cursive"], adjustFontFallback: false,
  src: [{ path: "./fonts/gaegu-400.woff2", weight: "400" }, { path: "./fonts/gaegu-700.woff2", weight: "700" }],
});

export const metadata: Metadata = {
  title: "Stillroom",
  description: "A quiet study room for your tasks, notes and focus.",
  applicationName: "Stillroom",
  appleWebApp: { capable: true, title: "Stillroom", statusBarStyle: "default" },
  icons: { icon: "/icons/icon.svg", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#e3dfe6",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The inline script sets data-theme before first paint, so the server HTML differs on purpose.
    <html lang="en" className={`${karla.variable} ${gowun.variable} ${gaegu.variable}`} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {children}
      </body>
    </html>
  );
}
