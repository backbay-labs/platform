module.exports = {
  root: true,
  env: { node: true, es2022: true },
  parserOptions: {
    ecmaVersion: "latest",
    sourceType: "module",
  },
  extends: ["eslint:recommended"],
  overrides: [
    {
      files: ["prisma.config.*", "prisma.config.ts", "prisma.config.mts"],
      rules: {
        "import/order": "off",
      },
    },
  ],
  rules: {
    "no-console": "off",
    "no-unused-vars": "off",
    "no-undef": "off", // TypeScript handles this
  },
  ignorePatterns: ["dist", "node_modules", "*.cjs", "coverage"],
};
