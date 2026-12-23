import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Modul native: jangan ikut di-bundle.
  serverExternalPackages: ["better-sqlite3"],
  poweredByHeader: false,
};

export default nextConfig;
