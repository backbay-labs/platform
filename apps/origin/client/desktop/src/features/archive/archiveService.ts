import type {
  CocoIndexStatus,
  ArtifactSearchRow,
  MemoryDetailRow,
  MemorySearchRow,
  RunSearchRow,
} from "./types";

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

export function normalizeServerUrl(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

export function encodeCyntraQuery(query: string, args: Record<string, unknown>): string {
  const keys = Object.keys(args).filter((key) => args[key] !== undefined && args[key] !== null);
  if (keys.length === 0) return query.trim();
  const lines: string[] = [];
  for (const key of keys.sort()) {
    lines.push(`${key}=${String(args[key])}`);
  }
  return `${query.trim()}\n[CYNTRA_ARGS]\n${lines.join("\n")}\n[/CYNTRA_ARGS]`;
}

export async function checkCocoIndexHealth(serverUrl: string): Promise<CocoIndexStatus> {
  try {
    const res = await fetch(`${serverUrl}/healthz`, { cache: "no-store" });
    if (!res.ok) {
      return { ok: false, version: null, error: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as { status?: unknown; version?: unknown };
    const status = asString(data.status);
    return {
      ok: status === "ok",
      version: asString(data.version),
      error: status === "ok" ? null : `status=${String(status)}`,
    };
  } catch (error) {
    return { ok: false, version: null, error: String(error) };
  }
}

async function queryHandler<T>(
  serverUrl: string,
  handler: string,
  query: string
): Promise<T[]> {
  const url = `${serverUrl}/cocoindex/api/flows/CyntraIndex/queryHandlers/${handler}?query=${encodeURIComponent(
    query
  )}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const payload = (await res.json()) as { results?: unknown };
  if (!Array.isArray(payload.results)) {
    throw new Error("Invalid response: expected results array");
  }
  return payload.results as T[];
}

export async function searchArtifacts(
  serverUrl: string,
  query: string,
  args: Record<string, unknown>
): Promise<ArtifactSearchRow[]> {
  const encoded = encodeCyntraQuery(query, args);
  return queryHandler<ArtifactSearchRow>(serverUrl, "search_artifacts", encoded);
}

export async function searchRuns(
  serverUrl: string,
  query: string,
  args: Record<string, unknown>
): Promise<RunSearchRow[]> {
  const encoded = encodeCyntraQuery(query, args);
  return queryHandler<RunSearchRow>(serverUrl, "search_runs", encoded);
}

export async function searchMemories(
  serverUrl: string,
  query: string,
  args: Record<string, unknown>
): Promise<MemorySearchRow[]> {
  const encoded = encodeCyntraQuery(query, args);
  return queryHandler<MemorySearchRow>(serverUrl, "search_memories", encoded);
}

export async function getMemory(
  serverUrl: string,
  args: Record<string, unknown>
): Promise<MemoryDetailRow | null> {
  const encoded = encodeCyntraQuery("*", args);
  const results = await queryHandler<MemoryDetailRow>(serverUrl, "get_memory", encoded);
  return results[0] ?? null;
}
