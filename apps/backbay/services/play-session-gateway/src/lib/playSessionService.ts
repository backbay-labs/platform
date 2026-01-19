import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { AegisClient, type AegisExecutionEvent, type AegisSecurityPolicy } from "./aegisClient";
import {
  buildModeConstraints,
  buildModeScopes,
  createCapabilityToken,
  hashCapabilityGrants,
  type CapabilityMode,
  type CapabilityScope,
} from "./capabilities";
import { env } from "./env";
import { buildRunReceipt, hashObject, normalizeHexHash, resolveControlApiHash, type PlayReceiptSession } from "./receipt";
import { storeSession, type SessionRecord } from "./sessionStore";
import { resolveTitleKind } from "./title";
import { createLiveKitIngress } from "./livekit";

const aegis = new AegisClient();

export async function createPlaySession(input: {
  mode: CapabilityMode;
  subject: string;
  title_id: string;
  title_version?: string;
  engine?: string;
  engine_version?: string;
  scenario_id?: string;
  park_name?: string;
  asset_pack_hash?: string;
  save_base_hash?: string;
  universe?: { id: string; name: string };
  world?: { id: string; name: string; version?: string };
}): Promise<SessionRecord> {
  const sessionId = randomUUID();
  const runId = `play_${sessionId}`;
  const controlApiHash = resolveControlApiHash(input.title_id, input.engine);
  const controlApiVersion = "v0";
  const scopes = buildModeScopes(input.mode, input.title_id, input.engine);
  const constraints = buildModeConstraints(input.mode, runId, sessionId);
  const token = await createCapabilityToken({
    subject: input.subject,
    scopes,
    constraints,
  });
  const grantsHash = hashCapabilityGrants([token]);

  const policy = buildPolicy();
  const policyHash = hashObject(policy);

  await aegis.createRun(runId, policy, "local");

  const titleKind = resolveTitleKind(input.title_id, input.engine);
  const rpcUrl = resolveRpcUrl(titleKind);
  let ingress = null;
  try {
    ingress = await createLiveKitIngress({
      room: sessionId,
      name: `play-${sessionId}`,
      identity: `ingress-${sessionId}`,
    });
  } catch (error) {
    console.warn("LiveKit ingress creation failed", error);
  }

  const session: SessionRecord = {
    sessionId,
    runId,
    mode: input.mode,
    createdAt: new Date().toISOString(),
    rpcUrl,
    titleId: input.title_id,
    titleVersion: input.title_version,
    engine: input.engine,
    engineVersion: input.engine_version,
    scenarioId: input.scenario_id,
    parkName: input.park_name,
    controlApiVersion,
    controlApiHash,
    capabilityGrantsHash: grantsHash,
    assetPackHash: input.asset_pack_hash,
    saveBaseHash: input.save_base_hash,
    capabilityToken: token,
    stream: { provider: "livekit", roomId: sessionId },
    streamIngress: ingress
      ? { ingressId: ingress.ingress_id, url: ingress.url, streamKey: ingress.stream_key }
      : undefined,
    universe: input.universe ?? { id: "backbay-play", name: "Backbay Play" },
    world: input.world ?? resolveDefaultWorld(titleKind),
    policyHash,
  };

  await maybeStartGameSession(session);
  storeSession(session);
  return session;
}

export async function recordRpcEvent(options: {
  runId: string;
  method: string;
  params: Record<string, unknown>;
}) {
  const event: AegisExecutionEvent = {
    event_id: randomUUID(),
    event_type: "tool_call",
    timestamp: new Date().toISOString(),
    run_id: options.runId,
    data: {
      tool_name: options.method,
      parameters: options.params,
    },
  };
  await aegis.recordEvent(event);
}

export async function completePlaySession(session: SessionRecord) {
  const ledger = await aegis.completeRun(session.runId, "completed");
  await aegis.verifyIntegrity(session.runId);

  const receiptSession: PlayReceiptSession = {
    session_id: session.sessionId,
    run_id: session.runId,
    title_id: session.titleId,
    title_version: session.titleVersion,
    engine: session.engine,
    engine_version: session.engineVersion,
    scenario_id: session.scenarioId,
    park_name: session.parkName,
    mode: session.mode,
    control_api_version: session.controlApiVersion,
    control_api_hash: session.controlApiHash,
    capability_grants_hash: session.capabilityGrantsHash,
    asset_pack_hash: session.assetPackHash,
    save_base_hash: session.saveBaseHash,
    save_final_hash: session.saveFinalHash,
    stream: session.stream ? { provider: session.stream.provider, room_id: session.stream.roomId } : undefined,
  };

  const receipt = buildRunReceipt({
    session: receiptSession,
    ledger: {
      root_hash: normalizeHexHash(ledger.root_hash) ?? ledger.root_hash,
      event_count: ledger.event_count,
      violation_count: ledger.violation_count,
    },
    policyHash: session.policyHash,
    universe: session.universe,
    world: session.world,
  });

  await persistReceipt(session.sessionId, receipt, ledger);
  await maybeEndGameSession(session);
  return { receipt, ledger };
}

function buildPolicy(): AegisSecurityPolicy {
  const allowlist = new Set(env.ALLOWED_EGRESS_DOMAINS);

  for (const url of [env.LIVEKIT_URL, env.GAME_RPC_URL, env.OPENRCT2_RPC_URL, env.BBDOOM_RPC_URL]) {
    if (!url) continue;
    try {
      const host = new URL(url).hostname;
      if (host) allowlist.add(host);
    } catch {
      // Ignore invalid URLs
    }
  }

  const allowed_domains = Array.from(allowlist);

  return {
    egress_mode: allowed_domains.length > 0 ? "allowlist" : "deny_all",
    allowed_domains,
    allowed_ip_cidrs: [],
    deny_domains: [],
    allowed_write_roots: ["/tmp"],
    forbidden_paths: ["/etc/passwd", "/etc/shadow", "/.ssh"],
    deny_exec_patterns: ["rm -rf /", "mkfs"],
    allow_tools: [] as CapabilityScope[],
    secret_patterns: [],
    max_runtime_seconds: 3600,
    max_output_bytes: 100 * 1024 * 1024,
  };
}

function resolveRpcUrl(titleKind: ReturnType<typeof resolveTitleKind>) {
  if (titleKind === "bbdoom") {
    if (!env.BBDOOM_RPC_URL) {
      throw new Error("BBDOOM_RPC_URL is required for BB DOOM sessions");
    }
    return env.BBDOOM_RPC_URL;
  }
  return env.OPENRCT2_RPC_URL || env.GAME_RPC_URL;
}

function resolveDefaultWorld(titleKind: ReturnType<typeof resolveTitleKind>) {
  if (titleKind === "bbdoom") {
    return { id: "bbdoom-aegis-drill", name: "BB DOOM Aegis Drill", version: "v0" };
  }
  return { id: "openrct2-parkops", name: "OpenRCT2 ParkOps" };
}

async function maybeStartGameSession(session: SessionRecord) {
  const kind = resolveTitleKind(session.titleId, session.engine);
  if (kind !== "bbdoom" && kind !== "openrct2") {
    return;
  }

  const baseUrl = resolveAdapterBaseUrl(session.rpcUrl);
  const response = await fetch(`${baseUrl}/sessions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      session_id: session.sessionId,
      run_id: session.runId,
      title_id: session.titleId,
      scenario_id: session.scenarioId,
      engine: session.engine,
      mode: session.mode,
      asset_pack_hash: session.assetPackHash,
      stream: session.streamIngress
        ? {
            ingress_url: session.streamIngress.url,
            ingress_key: session.streamIngress.streamKey,
            room_id: session.stream?.roomId,
          }
        : undefined,
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    const label = kind === "bbdoom" ? "BB DOOM" : "OpenRCT2";
    throw new Error(`${label} adapter session start failed: ${text}`);
  }
}

async function maybeEndGameSession(session: SessionRecord) {
  const kind = resolveTitleKind(session.titleId, session.engine);
  if (kind !== "bbdoom" && kind !== "openrct2") {
    return;
  }

  try {
    const baseUrl = resolveAdapterBaseUrl(session.rpcUrl);
    await fetch(`${baseUrl}/sessions/${session.sessionId}/end`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ run_id: session.runId }),
    });
  } catch (error) {
    const label = kind === "bbdoom" ? "BB DOOM" : "OpenRCT2";
    console.warn(`${label} adapter session end failed`, error);
  }
}

function resolveAdapterBaseUrl(rpcUrl: string) {
  const url = new URL(rpcUrl);
  url.pathname = url.pathname.replace(/\/rpc\/?$/, "");
  return url.toString().replace(/\/$/, "");
}

async function persistReceipt(sessionId: string, receipt: Record<string, unknown>, ledger: Record<string, unknown>) {
  const dir = path.join(env.PLAY_RECEIPT_ROOT, sessionId);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, "receipt.json"), JSON.stringify(receipt, null, 2));
  await fs.writeFile(path.join(dir, "ledger.json"), JSON.stringify(ledger, null, 2));
}
