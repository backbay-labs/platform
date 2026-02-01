import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { canonicalize } from "./canonical";
import { env } from "./env";
import type { CapabilityMode } from "./capabilities";
import { resolveTitleKind } from "./title";

export interface PlayReceiptSession {
  session_id: string;
  run_id: string;
  title_id: string;
  title_version?: string;
  engine?: string;
  engine_version?: string;
  scenario_id?: string;
  park_name?: string;
  mode: CapabilityMode;
  control_api_version: string;
  control_api_hash: string;
  capability_grants_hash: string;
  asset_pack_hash?: string;
  save_base_hash?: string;
  save_final_hash?: string;
  stream?: { provider: string; room_id: string };
}

export interface LedgerSummary {
  root_hash: string;
  event_count: number;
  violation_count: number;
}

export interface RunReceipt {
  version: "2.0.0";
  receipt_id: string;
  universe: { id: string; name: string };
  world: { id: string; name: string; version?: string };
  run: { id: string; timestamp: string; git_sha: string; toolchain: string };
  artifacts: {
    manifest_hash: string;
    ledger_root?: string;
  };
  verdict: {
    passed: boolean;
  };
  play: {
    title_id: string;
    title_version?: string;
    engine?: string;
    engine_version?: string;
    session_id: string;
    mode: CapabilityMode;
    scenario_id?: string;
    park_name?: string;
    save_base_hash?: string;
    save_final_hash?: string;
    control_api_version: string;
    control_api_hash: string;
    capability_grants_hash: string;
    asset_pack_hash?: string;
    stream?: { provider: string; room_id: string };
  };
  provenance?: {
    policy_hash?: string;
  };
}

export function buildRunReceipt(options: {
  session: PlayReceiptSession;
  ledger: LedgerSummary;
  policyHash?: string;
  universe: { id: string; name: string };
  world: { id: string; name: string; version?: string };
}): RunReceipt {
  const manifest = {
    session_id: options.session.session_id,
    run_id: options.session.run_id,
    title_id: options.session.title_id,
    mode: options.session.mode,
    control_api_hash: options.session.control_api_hash,
    capability_grants_hash: options.session.capability_grants_hash,
    event_count: options.ledger.event_count,
  };
  const manifest_hash = hashObject(manifest);
  const ledger_root = normalizeHexHash(options.ledger.root_hash);

  return {
    version: "2.0.0",
    receipt_id: options.session.session_id,
    universe: options.universe,
    world: options.world,
    run: {
      id: options.session.run_id,
      timestamp: new Date().toISOString(),
      git_sha: "0".repeat(40),
      toolchain: "play-session-gateway@0.1.0",
    },
    artifacts: {
      manifest_hash,
      ledger_root,
    },
    verdict: {
      passed: options.ledger.violation_count === 0,
    },
    play: {
      title_id: options.session.title_id,
      title_version: options.session.title_version,
      engine: options.session.engine,
      engine_version: options.session.engine_version,
      session_id: options.session.session_id,
      mode: options.session.mode,
      scenario_id: options.session.scenario_id,
      park_name: options.session.park_name,
      save_base_hash: options.session.save_base_hash,
      save_final_hash: options.session.save_final_hash,
      control_api_version: options.session.control_api_version,
      control_api_hash: options.session.control_api_hash,
      capability_grants_hash: options.session.capability_grants_hash,
      asset_pack_hash: options.session.asset_pack_hash,
      stream: options.session.stream,
    },
    provenance: options.policyHash ? { policy_hash: options.policyHash } : undefined,
  };
}

export function resolveControlApiHash(titleId?: string, engine?: string): string {
  if (env.CONTROL_API_HASH) return env.CONTROL_API_HASH;
  const kind = resolveTitleKind(titleId, engine);
  const schemaPath = new URL(`../../schemas/${kind}-rpc.schema.json`, import.meta.url);
  const schema = JSON.parse(readFileSync(schemaPath, "utf8"));
  return hashObject(schema);
}

export function hashObject(value: unknown): string {
  const canonical = canonicalize(value);
  const hash = createHash("sha256").update(canonical).digest("hex");
  return `0x${hash}`;
}

export function normalizeHexHash(value: string | undefined): string | undefined {
  if (!value) return undefined;
  if (value.startsWith("0x")) return value;
  return `0x${value}`;
}
