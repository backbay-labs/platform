import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Vitest configuration for visual regression testing with Storybook
 *
 * This config is used for running visual tests against Storybook stories
 * using Playwright browser automation.
 */
export default defineConfig({
  plugins: [react()],
  test: {
    name: "visual",
    globals: true,
    environment: "node",
    include: ["**/*.visual.test.{ts,tsx}"],
    testTimeout: 30000,
    hookTimeout: 30000,
    pool: "forks",
    poolOptions: {
      forks: {
        singleFork: true,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
