import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Paket penanda milik Next.js; tidak ada artinya di luar bundler-nya.
      "server-only": fileURLToPath(new URL("./tests/empty.ts", import.meta.url)),
    } },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
