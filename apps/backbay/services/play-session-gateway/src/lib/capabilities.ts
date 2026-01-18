import { createHash, randomUUID } from "crypto";
import * as ed from "@noble/ed25519";
import { canonicalize } from "./canonical";
import { env } from "./env";
import { resolveTitleKind } from "./title";

export type CapabilityMode = "cfo" | "builder" | "full";

export const CAPABILITY_SCOPES = {
  observe: [
    "observe.meta",
    "observe.finance",
    "observe.rides",
    "observe.staff",
    "observe.guests",
    "observe.alerts",
    "observe.heatmap",
  ],
  builderObserve: ["observe.map.window", "observe.placement.candidates"],
  cfoActs: [
    "act.pricing.set_ride",
    "act.pricing.set_park_entry",
    "act.marketing.start",
    "act.marketing.stop",
    "act.staff.hire",
    "act.staff.fire",
    "act.maintenance.set_interval",
    "act.operations.open_close_ride",
    "act.finance.loan.set",
    "act.finance.loan.pay",
    "act.research.set_budget",
  ],
  builderActs: [
    "act.build.path.add",
    "act.build.path.remove",
    "act.build.place_object",
    "act.build.repair_path",
  ],
  fullActs: [
    "act.ride.build",
    "act.scenery.place",
    "act.terrain.raise",
    "act.terrain.lower",
    "act.water.add",
    "act.water.remove",
  ],
  bbdoomObserve: ["observe.player", "observe.objectives", "observe.events"],
  bbdoomActs: [
    "act.move",
    "act.look",
    "act.fire",
    "act.use",
    "act.switchWeapon",
    "act.toggleAutopilot",
  ],
  stream: ["stream.join"],
  session: ["session.end"],
} as const;

export type CapabilityScope = (typeof CAPABILITY_SCOPES)[keyof typeof CAPABILITY_SCOPES][number];

export interface CapabilityConstraints {
  run_id: string;
  session_id: string;
  rate_limit?: string;
  tile_window?: [number, number];
  max_path_len?: number;
  max_objects_per_call?: number;
}

export interface CapabilityToken {
  token_id: string;
  issuer: string;
  subject: string;
  scopes: CapabilityScope[];
  constraints: CapabilityConstraints;
  not_before: string;
  expires_at: string;
  signature: string;
}

const DEFAULT_TILE_WINDOW: [number, number] = [64, 64];

export function buildModeScopes(mode: CapabilityMode, titleId?: string, engine?: string): CapabilityScope[] {
  const common = [...CAPABILITY_SCOPES.stream, ...CAPABILITY_SCOPES.session];
  const titleKind = resolveTitleKind(titleId, engine);

  if (titleKind === "bbdoom") {
    return [...common, ...CAPABILITY_SCOPES.bbdoomObserve, ...CAPABILITY_SCOPES.bbdoomActs];
  }

  const base = [...CAPABILITY_SCOPES.observe, ...common];
  if (mode === "cfo") return [...base, ...CAPABILITY_SCOPES.cfoActs];
  if (mode === "builder") {
    return [...base, ...CAPABILITY_SCOPES.builderObserve, ...CAPABILITY_SCOPES.cfoActs, ...CAPABILITY_SCOPES.builderActs];
  }
  return [
    ...base,
    ...CAPABILITY_SCOPES.builderObserve,
    ...CAPABILITY_SCOPES.cfoActs,
    ...CAPABILITY_SCOPES.builderActs,
    ...CAPABILITY_SCOPES.fullActs,
  ];
}

export function buildModeConstraints(
  mode: CapabilityMode,
  runId: string,
  sessionId: string
): CapabilityConstraints {
  const constraints: CapabilityConstraints = {
    run_id: runId,
    session_id: sessionId,
    rate_limit: "30/min",
  };
  if (mode !== "cfo") {
    constraints.tile_window = DEFAULT_TILE_WINDOW;
    constraints.max_path_len = 8;
    constraints.max_objects_per_call = 3;
  }
  return constraints;
}

export async function createCapabilityToken(options: {
  subject: string;
  scopes: CapabilityScope[];
  constraints: CapabilityConstraints;
  ttlSeconds?: number;
}): Promise<CapabilityToken> {
  const now = new Date();
  const ttlSeconds = options.ttlSeconds ?? env.CAPABILITY_TTL_SECONDS;
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);

  const issuerKey = await getIssuerPublicKey();
  const payload = {
    token_id: randomUUID(),
    issuer: issuerKey,
    subject: options.subject,
    scopes: options.scopes,
    constraints: options.constraints,
    not_before: now.toISOString(),
    expires_at: expiresAt.toISOString(),
  };

  const signature = await signPayload(payload);
  return { ...payload, signature };
}

export function encodeCapabilityToken(token: CapabilityToken): string {
  return Buffer.from(JSON.stringify(token), "utf8").toString("base64url");
}

export function decodeCapabilityToken(encoded: string): CapabilityToken {
  const json = Buffer.from(encoded, "base64url").toString("utf8");
  return JSON.parse(json) as CapabilityToken;
}

export async function verifyCapabilityToken(token: CapabilityToken): Promise<boolean> {
  const publicKey = await getIssuerPublicKey();
  const payload = { ...token };
  delete (payload as Partial<CapabilityToken>).signature;
  const canonical = canonicalize(payload);
  const signatureBytes = decodeKey(token.signature);
  const message = new TextEncoder().encode(canonical);
  return ed.verify(signatureBytes, message, decodeKey(publicKey));
}

export function isTokenActive(token: CapabilityToken, now = new Date()): boolean {
  const notBefore = new Date(token.not_before);
  const expiresAt = new Date(token.expires_at);
  return now >= notBefore && now <= expiresAt;
}

export function hashCapabilityGrants(tokens: CapabilityToken[]): string {
  const summary = tokens.map((token) => ({
    token_id: token.token_id,
    issuer: token.issuer,
    subject: token.subject,
    scopes: token.scopes,
    constraints: token.constraints,
    not_before: token.not_before,
    expires_at: token.expires_at,
  }));
  const canonical = canonicalize(summary);
  const hash = createHash("sha256").update(canonical).digest("hex");
  return `0x${hash}`;
}

async function signPayload(payload: Record<string, unknown>): Promise<string> {
  const privateKey = await getIssuerPrivateKey();
  const canonical = canonicalize(payload);
  const message = new TextEncoder().encode(canonical);
  const signature = await ed.sign(message, privateKey);
  return Buffer.from(signature).toString("base64url");
}

async function getIssuerPrivateKey(): Promise<Uint8Array> {
  if (!env.CAPABILITY_PRIVATE_KEY) {
    throw new Error("PLAY_CAPABILITY_PRIVATE_KEY is required for token signing");
  }
  return decodeKey(env.CAPABILITY_PRIVATE_KEY);
}

async function getIssuerPublicKey(): Promise<string> {
  if (env.CAPABILITY_PUBLIC_KEY) return env.CAPABILITY_PUBLIC_KEY;
  const privateKey = await getIssuerPrivateKey();
  const publicKey = await ed.getPublicKey(privateKey);
  return `aegis:ed25519:${Buffer.from(publicKey).toString("hex")}`;
}

function decodeKey(key: string): Uint8Array {
  const trimmed = key.replace("aegis:ed25519:", "").trim();
  const hex = trimmed.startsWith("0x") ? trimmed.slice(2) : trimmed;
  if (/^[0-9a-fA-F]+$/.test(hex) && (hex.length === 64 || hex.length === 128)) {
    const bytes = Uint8Array.from(hex.match(/.{1,2}/g)!.map((b) => parseInt(b, 16)));
    return hex.length === 128 ? bytes.slice(0, 32) : bytes;
  }
  return Buffer.from(trimmed, "base64url");
}
