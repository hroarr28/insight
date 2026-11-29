import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    exclude: [
      "src/lib/admin-auth.test.ts",
      "src/lib/answer-view.test.ts",
      "src/lib/rate-limit.test.ts",
      "src/lib/replay.test.ts",
      "src/lib/spend-cap.test.ts",
    ],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
