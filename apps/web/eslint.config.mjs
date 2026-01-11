import { FlatCompat } from "@eslint/eslintrc";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const compat = new FlatCompat({ baseDirectory: __dirname });

export default [
  {
    ignores: ["next.config.mjs", "*.config.mjs", ".next/", "node_modules/", "dist/", "build/"],
  },
  ...compat.extends(
    "next/core-web-vitals",
    "plugin:@tanstack/eslint-plugin-query/recommended",
  ),
  {
    rules: {
      "no-console": "warn",
    },
  },
];
