/**
 * Aegis Tauri IPC Service
 *
 * Provides frontend access to:
 * - Transparency log (publish facts, get proofs)
 * - Shell manager (sandbox AI agents)
 * - Permission management
 */

import { invoke } from "@tauri-apps/api/core";

// =====================================================
// Types
// =====================================================

export type PermissionLevel = "basic" | "network" | "full";

export interface PermissionFlags {
  wasmSandbox: boolean;
  policyGuards: boolean;
  receipts: boolean;
  dnsFiltering: boolean;
  httpProxy: boolean;
  tlsInterception: boolean;
  kernelTelemetry: boolean;
}

export interface PermissionStatus {
  currentLevel: PermissionLevel;
  flags: PermissionFlags;
  upgradeAvailable: boolean;
  nextLevel: PermissionLevel | null;
  platform: string;
}

export interface PermissionRequest {
  level: PermissionLevel;
  title: string;
  description: string;
  capabilities: string[];
  platformNotes: string | null;
  requiresAdmin: boolean;
}

export interface ShellInfo {
  available: boolean;
  binaryPath: string | null;
  version: string | null;
  supportedModes: string[];
  microvmAvailable: boolean;
}

export interface ShellRunConfig {
  command: string;
  args?: string[];
  workdir?: string;
  mode?: "wasm" | "local" | "microvm";
  proxyLevel?: "dns-only" | "full-proxy" | "logging-only";
  issueId?: string;
  env?: Record<string, string>;
}

export interface ShellRunStatus {
  runId: string;
  running: boolean;
  exitCode: number | null;
  startedAt: string;
  endedAt: string | null;
  mode: string;
  command: string;
  eventCount: number;
  violationCount: number;
}

export interface AegisStatus {
  mode: string;
  localRunning: boolean;
  localLogId: string | null;
  localCheckpointCount: number;
  remoteUrl: string | null;
  lastSync: string | null;
  syncStatus: string | null;
}

export interface PublishResult {
  envelopeHash: string;
  seq: number;
  logId: string;
}

export interface Checkpoint {
  schema: string;
  logId: string;
  checkpointSeq: number;
  prevCheckpointHash: string | null;
  merkleRoot: string;
  treeSize: number;
  issuedAt: string;
}

export interface InclusionProof {
  schema: string;
  logId: string;
  checkpointSeq: number;
  treeSize: number;
  logIndex: number;
  envelopeHash: string;
  auditPath: string[];
}

export interface VerifyResult {
  valid: boolean;
  envelopeHash: string;
  checkpointSeq: number;
  merkleRoot: string;
  witnessesVerified: number;
  error: string | null;
}

export interface AegisConfig {
  mode: string;
  logSeedHex: string | null;
  witnessSeedHex: string | null;
  localNatsUrl: string | null;
  remoteUrl: string | null;
  syncIntervalSecs: number;
  autoStart: boolean;
  autoVerifyRemote: boolean;
}

// =====================================================
// Permission API
// =====================================================

export async function getPermissionStatus(): Promise<PermissionStatus> {
  return invoke<PermissionStatus>("aegis_permission_status");
}

export async function getPermissionRequest(level: PermissionLevel): Promise<PermissionRequest> {
  return invoke<PermissionRequest>("aegis_permission_request", { level });
}

export async function grantPermission(level: PermissionLevel): Promise<PermissionStatus> {
  return invoke<PermissionStatus>("aegis_permission_grant", { params: { level } });
}

// =====================================================
// Shell API
// =====================================================

export async function getShellInfo(): Promise<ShellInfo> {
  return invoke<ShellInfo>("aegis_shell_info");
}

export async function initShell(): Promise<boolean> {
  return invoke<boolean>("aegis_init_shell");
}

export async function startShellRun(config: ShellRunConfig): Promise<string> {
  return invoke<string>("aegis_shell_run", { params: config });
}

export async function stopShellRun(runId: string): Promise<number | null> {
  return invoke<number | null>("aegis_shell_stop", { params: { runId } });
}

export async function getShellRunStatus(runId: string): Promise<ShellRunStatus | null> {
  return invoke<ShellRunStatus | null>("aegis_shell_run_status", { params: { runId } });
}

export async function listShellRuns(): Promise<ShellRunStatus[]> {
  return invoke<ShellRunStatus[]>("aegis_shell_list_runs");
}

// =====================================================
// Transparency Log API
// =====================================================

export async function getAegisStatus(): Promise<AegisStatus> {
  return invoke<AegisStatus>("aegis_status");
}

export async function startAegis(): Promise<{ logId: string; witnessId: string }> {
  return invoke("aegis_start");
}

export async function stopAegis(): Promise<void> {
  return invoke("aegis_stop");
}

export async function publishFact(fact: unknown): Promise<PublishResult> {
  return invoke<PublishResult>("aegis_publish", { params: { fact } });
}

export async function getCheckpoint(seq?: number): Promise<Checkpoint | null> {
  return invoke<Checkpoint | null>("aegis_get_checkpoint", { params: { seq } });
}

export async function getInclusionProof(envelopeHash: string): Promise<InclusionProof> {
  return invoke<InclusionProof>("aegis_get_proof", { params: { envelopeHash } });
}

export async function verifyProof(envelopeHash: string): Promise<VerifyResult> {
  return invoke<VerifyResult>("aegis_verify", { params: { envelopeHash } });
}

export async function forceCheckpoint(): Promise<Checkpoint> {
  return invoke<Checkpoint>("aegis_force_checkpoint");
}

export async function getAegisConfig(): Promise<AegisConfig> {
  return invoke<AegisConfig>("aegis_get_config");
}

export async function configureAegis(config: Partial<{
  mode: string;
  remoteUrl: string;
  syncIntervalSecs: number;
  autoStart: boolean;
}>): Promise<void> {
  return invoke("aegis_configure", { params: config });
}
