import { defineConfig } from "prisma/config";

// NOTE: Prisma 7's jiti loader does not reliably execute side-effect imports
// like `dotenv/config`. Set DATABASE_URL as an environment variable, or use
// the --url flag:
//   npx prisma db push --url "$(grep DATABASE_URL .env | cut -d= -f2-)"
//
// The convenience scripts in package.json handle this automatically.

export default defineConfig({
  schema: "./schema.prisma",

  datasource: {
    url: process.env.DATABASE_URL ?? "",
  },
});
