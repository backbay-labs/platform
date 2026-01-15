/* eslint-disable import/order */
/* eslint-disable import/no-unresolved */
/* prettier-ignore */
import "dotenv/config"; // eslint-disable-line import/no-unresolved
import { defineConfig, env } from "@prisma/config"; // eslint-disable-line import/no-unresolved

export default defineConfig({
  schema: "./schema.prisma",
  migrations: {
    path: "./migrations",
    seed: "bun prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
