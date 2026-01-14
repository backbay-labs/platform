/**
 * Ledger stats Tauri IPC service
 */

import { invoke } from "@tauri-apps/api/core";
import type { LedgerStats } from "@/types";

const CACHE_TTL_MS = 10000;
const ledgerCache = new Map<string, { expiresAt: number; value: LedgerStats }>();
const inflight = new Map<string, Promise<LedgerStats>>();

function cacheKey(projectRoot: string, runId?: string | null): string {
  return `${projectRoot}::${runId ?? "global"}`;
}

export async function getLedgerStats(params: {
  projectRoot: string;
  runId?: string | null;
}): Promise<LedgerStats> {
  const key = cacheKey(params.projectRoot, params.runId);
  const now = Date.now();
  const cached = ledgerCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const pending = inflight.get(key);
  if (pending) {
    return pending;
  }

  const payload: { projectRoot: string; runId?: string } = {
    projectRoot: params.projectRoot,
  };
  if (params.runId) {
    payload.runId = params.runId;
  }

  const promise = invoke<LedgerStats>("ledger_stats", { params: payload })
    .then((result) => {
      ledgerCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value: result });
      inflight.delete(key);
      return result;
    })
    .catch((err) => {
      inflight.delete(key);
      throw err;
    });

  inflight.set(key, promise);
  return promise;
}
