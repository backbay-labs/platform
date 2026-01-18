/**
 * Glia Daemon Protocol (v0)
 *
 * Lightweight newline-delimited JSON RPC over Unix domain sockets.
 *
 * Design goals:
 * - Human-readable, debuggable (one JSON object per line)
 * - Local-only (Unix socket), suitable for background service + TUI
 * - Extensible (method is an open string; params/result are opaque)
 */

import { z } from "zod"

export const DEFAULT_GLIA_DAEMON_SOCKET = "/tmp/glia.sock"

export const DaemonRequest = z.object({
  id: z.string().min(1),
  method: z.string().min(1),
  params: z.unknown().optional(),
})

export type DaemonRequest = z.infer<typeof DaemonRequest>

export const DaemonError = z.object({
  message: z.string(),
  code: z.string().optional(),
  details: z.unknown().optional(),
})

export type DaemonError = z.infer<typeof DaemonError>

export const DaemonResponse = z.union([
  z.object({
    id: z.string().min(1),
    ok: z.literal(true),
    result: z.unknown(),
  }),
  z.object({
    id: z.string().min(1),
    ok: z.literal(false),
    error: DaemonError,
  }),
])

export type DaemonResponse = z.infer<typeof DaemonResponse>

export const BridgeRecord = z.object({
  name: z.string().min(1),
  kind: z.string().min(1),
  endpoint: z.string().min(1),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
})

export type BridgeRecord = z.infer<typeof BridgeRecord>

export const DaemonHealth = z.object({
  status: z.literal("ok"),
  version: z.string(),
  pid: z.number().int().positive(),
  startedAt: z.number().int().nonnegative(),
  uptimeMs: z.number().int().nonnegative(),
  socketPath: z.string(),
  bridges: z.object({
    count: z.number().int().nonnegative(),
  }),
})

export type DaemonHealth = z.infer<typeof DaemonHealth>

