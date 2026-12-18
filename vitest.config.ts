import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    // Database tests talk to a remote MongoDB Atlas database, a slow round trip each.
    testTimeout: 60000,
    hookTimeout: 60000,
    include: ["tests/**/*.test.ts"],
    env: {
      // Placeholder so importing the Prisma client never fails. Nothing connects
      // until a query runs, and DB tests only run when TEST_DATABASE_URL is set.
      DATABASE_URL: "mongodb://localhost:27017/watchlist",
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
