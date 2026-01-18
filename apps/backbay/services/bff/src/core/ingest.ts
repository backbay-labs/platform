import { Elysia } from "elysia";
import { env } from "../lib/env";
import { ForbiddenError } from "./errors";

const HEADER_NAME = "x-backbay-ingest-token";

function getHeader(headers: Record<string, string | undefined>, name: string): string | undefined {
  const lower = name.toLowerCase();
  return headers[lower] ?? headers[name] ?? headers[name.toLowerCase()];
}

export const requireIngest = new Elysia({ name: "require-ingest" }).derive(({ headers }) => {
  const h = headers as Record<string, string | undefined>;

  if (!env.INGEST_TOKEN) {
    if (env.NODE_ENV === "production") {
      throw new ForbiddenError("Ingest is disabled (missing INGEST_TOKEN)");
    }
    return {};
  }

  const provided = getHeader(h, HEADER_NAME);
  if (!provided || provided !== env.INGEST_TOKEN) {
    throw new ForbiddenError("Invalid ingest token");
  }

  return {};
});

