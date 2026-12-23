import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { getSettings } from "@/server/services/settings";
import "./globals.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { default: "My Wardrobe", template: "%s · My Wardrobe" },
  description: "Kelola lemari, pemakaian harian, dan jadwal mencuci.",
  icons: "/icon.svg",
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f8f6f1" }, { media: "(prefers-color-scheme: dark)", color: "#171817" }], viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={getSettings().theme === "dark" ? "dark" : undefined}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
