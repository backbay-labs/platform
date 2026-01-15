import type { KnipConfig } from "knip";

const config: KnipConfig = {
  project: [
    "src/**/*.{ts,tsx,js,jsx}",
  ],
  ignore: [
    ".next/**",
    "node_modules/**",
    "coverage/**",
  ],
};

export default config;
