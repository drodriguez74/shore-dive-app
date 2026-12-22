import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Space_Grotesk } from "next/font/google";
import { OfflineAutoRefresh } from "@/components/offline/offline-auto-refresh";
import { BottomNav } from "@/components/site-header/bottom-nav";
import { SiteHeader } from "@/components/site-header/site-header";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Display/headline font — see creative/design-system/DESIGN_SYSTEM.md §3.
// Free Google Font, self-hosted at build time via next/font/google (no
// runtime request, no cost). Exposed as --font-display via globals.css's
// @theme inline block, consistent with tokens.css.
const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Shore Dive",
  description:
    "Discover and safely dive hyper-local shore sites — offline-first, community-sourced, zero monetization.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Shore Dive",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b1220",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${spaceGrotesk.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] sm:pb-0">
        <SiteHeader />
        <OfflineAutoRefresh />
        {children}
        <BottomNav />
      </body>
    </html>
  );
}
