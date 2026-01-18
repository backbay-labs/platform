import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "./schema.prisma",
  
  datasource: {
    // Using pooler connection (IPv4 compatible) for Supabase
    url: "postgresql://postgres.vndmuqjtmdnqwvdoyvhu:Gxf98kZ_7uj.GM+@aws-0-us-west-2.pooler.supabase.com:5432/postgres",
  },
});
