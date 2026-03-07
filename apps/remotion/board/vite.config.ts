import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  root: __dirname,
  server: {
    port: 4101,
    proxy: {
      "/api": "http://localhost:4100",
    },
  },
  resolve: {
    alias: {
      // Allow importing from the main Remotion src
      "@compositions": path.resolve(__dirname, "../src/compositions"),
      "@schemas": path.resolve(__dirname, "../src/cinema-schemas"),
    },
  },
});
