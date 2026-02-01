/**
 * Glia Daemon Server
 *
 * Background service that maintains "bridges" (connections/registrations)
 * and exposes a local RPC interface for the TUI/CLI.
 *
 * NOTE: This daemon is intentionally local-only (Unix socket) and uses
 * newline-delimited JSON messages to keep it easy to introspect.
 */

import net from "node:net"
import { randomUUID, createHash } from "node:crypto"
import { mkdir, rm, unlink } from "node:fs/promises"
import { dirname } from "node:path"

import { DaemonRequest, DEFAULT_GLIA_DAEMON_SOCKET, type BridgeRecord, type DaemonResponse } from "./protocol"
import { computeReceiptHash, normalizeHexHash } from "../trust"

export interface GliaDaemonOptions {
  socketPath?: string
  version?: string
}

type DaemonEventLevel = "info" | "warn" | "error"

interface DaemonEvent {
  ts: number
  level: DaemonEventLevel
  message: string
  data?: unknown
}

interface AcceptedResult {
  taskId: string
  acceptedAt: number
  status: string
  receiptHash: string
  receipt: {
    source: "file" | "inline"
    path?: string
    canonicalJson: string
    computedHash: string
  }
  bundle?: {
    path: string
    computedSha256: string
    expectedSha256: string
    ok: boolean
  }
  task: unknown
}

export class GliaDaemon {
  private readonly socketPath: string
  private readonly version: string
  private readonly startedAt: number
  private readonly bridges: Map<string, BridgeRecord>
  private readonly events: DaemonEvent[]
  private readonly watches: Map<string, { interval: number; lastStatus?: string }>
  private readonly accepted: Map<string, AcceptedResult>
  private server: net.Server | null = null

  constructor(options: GliaDaemonOptions = {}) {
    this.socketPath = options.socketPath ?? DEFAULT_GLIA_DAEMON_SOCKET
    this.version = options.version ?? "0.1.0"
    this.startedAt = Date.now()
    this.bridges = new Map()
    this.events = []
    this.watches = new Map()
    this.accepted = new Map()
  }

  getSocketPath(): string {
    return this.socketPath
  }

  isRunning(): boolean {
    return this.server !== null
  }

  async start(): Promise<void> {
    if (this.server) return

    // Ensure the socket directory exists
    await mkdir(dirname(this.socketPath), { recursive: true })

    // Remove stale socket (if any)
    // `rm` is safe whether it's a file or a broken socket entry.
    await rm(this.socketPath, { force: true }).catch(() => undefined)

    this.server = net.createServer((socket) => {
      socket.setEncoding("utf8")

      let buffer = ""

      socket.on("data", (chunk: string) => {
        buffer += chunk

        while (true) {
          const newline = buffer.indexOf("\n")
          if (newline === -1) break

          const line = buffer.slice(0, newline).trim()
          buffer = buffer.slice(newline + 1)

          if (!line) continue

          let parsed: unknown
          try {
            parsed = JSON.parse(line)
          } catch (err) {
            const resp: DaemonResponse = {
              id: randomUUID(),
              ok: false,
              error: {
                code: "PARSE_ERROR",
                message: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
              },
            }
            socket.write(JSON.stringify(resp) + "\n")
            continue
          }

          const reqResult = DaemonRequest.safeParse(parsed)
          if (!reqResult.success) {
            const resp: DaemonResponse = {
              id: randomUUID(),
              ok: false,
              error: {
                code: "BAD_REQUEST",
                message: "Invalid request shape",
                details: reqResult.error.flatten(),
              },
            }
            socket.write(JSON.stringify(resp) + "\n")
            continue
          }

          void this.handleRequest(reqResult.data)
            .then((resp) => {
              socket.write(JSON.stringify(resp) + "\n")
            })
            .catch((err) => {
              const resp: DaemonResponse = {
                id: reqResult.data.id,
                ok: false,
                error: {
                  code: "INTERNAL_ERROR",
                  message: err instanceof Error ? err.message : String(err),
                },
              }
              socket.write(JSON.stringify(resp) + "\n")
            })
        }
      })
    })

    await new Promise<void>((resolve, reject) => {
      this.server!.once("error", reject)
      this.server!.listen(this.socketPath, () => resolve())
    })
  }

  async stop(): Promise<void> {
    if (!this.server) return

    const server = this.server
    this.server = null

    // Stop watches
    for (const w of this.watches.values()) {
      clearInterval(w.interval)
    }
    this.watches.clear()

    await new Promise<void>((resolve) => server.close(() => resolve()))

    // Best-effort cleanup
    await unlink(this.socketPath).catch(() => undefined)
  }

  private getHealth() {
    return {
      status: "ok" as const,
      version: this.version,
      pid: process.pid,
      startedAt: this.startedAt,
      uptimeMs: Date.now() - this.startedAt,
      socketPath: this.socketPath,
      bridges: { count: this.bridges.size },
    }
  }

  private pushEvent(level: DaemonEventLevel, message: string, data?: unknown): void {
    this.events.push({ ts: Date.now(), level, message, data })
    const max = 200
    if (this.events.length > max) this.events.splice(0, this.events.length - max)
  }

  private getBridge(name: string): BridgeRecord | null {
    return this.bridges.get(name) ?? null
  }

  private getMarketBaseUrl(bridgeName: string): string | null {
    const b = this.getBridge(bridgeName)
    if (!b) return null
    const endpoint = b.endpoint.trim()
    if (!endpoint) return null
    if (!endpoint.startsWith("http://") && !endpoint.startsWith("https://")) return null
    return endpoint.replace(/\/+$/, "")
  }

  private getKernelApiKey(): string | null {
    return process.env.CYNTRA_API_KEY ?? process.env.GLIA_MARKET_API_KEY ?? null
  }

  private async marketFetchJson(
    bridgeName: string,
    path: string,
    init: RequestInit = {}
  ): Promise<{ ok: true; data: unknown } | { ok: false; code: string; message: string; details?: unknown }> {
    const baseUrl = this.getMarketBaseUrl(bridgeName)
    if (!baseUrl) {
      return { ok: false, code: "MARKET_NOT_CONFIGURED", message: `Market bridge '${bridgeName}' not configured` }
    }

    const apiKey = this.getKernelApiKey()
    if (!apiKey) {
      return { ok: false, code: "MISSING_API_KEY", message: "Set CYNTRA_API_KEY (or GLIA_MARKET_API_KEY) to call the market" }
    }

    const url = `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`
    const headers: HeadersInit = {
      ...(init.headers ?? {}),
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    }

    // Optional identity header used by kernel marketplace
    const keyId = process.env.GLIA_KEYID
    if (keyId) {
      ;(headers as Record<string, string>)["x-cyntra-keyid"] = keyId
    }

    try {
      const res = await fetch(url, { ...init, headers })
      const text = await res.text()
      const contentType = res.headers.get("content-type") ?? ""

      let parsed: unknown = text
      if (contentType.includes("application/json")) {
        try {
          parsed = text ? JSON.parse(text) : null
        } catch (err) {
          return { ok: false, code: "BAD_JSON", message: `Market returned invalid JSON: ${err instanceof Error ? err.message : String(err)}` }
        }
      }

      if (!res.ok) {
        return {
          ok: false,
          code: `HTTP_${res.status}`,
          message: typeof parsed === "string" ? parsed : `HTTP ${res.status}`,
          details: parsed,
        }
      }

      return { ok: true, data: parsed }
    } catch (err) {
      return { ok: false, code: "FETCH_ERROR", message: err instanceof Error ? err.message : String(err) }
    }
  }

  private async handleRequest(req: DaemonRequest): Promise<DaemonResponse> {
    switch (req.method) {
      case "health": {
        return { id: req.id, ok: true, result: this.getHealth() }
      }

      case "events.list": {
        return { id: req.id, ok: true, result: [...this.events] }
      }

      case "events.clear": {
        this.events.splice(0, this.events.length)
        return { id: req.id, ok: true, result: { cleared: true } }
      }

      case "bridge.list": {
        return { id: req.id, ok: true, result: Array.from(this.bridges.values()) }
      }

      case "bridge.upsert": {
        const params = req.params as Partial<BridgeRecord> | undefined
        const name = params?.name?.trim()
        const kind = params?.kind?.trim()
        const endpoint = params?.endpoint?.trim()

        if (!name || !kind || !endpoint) {
          return {
            id: req.id,
            ok: false,
            error: { code: "BAD_PARAMS", message: "bridge.upsert requires {name, kind, endpoint}" },
          }
        }

        const now = Date.now()
        const existing = this.bridges.get(name)
        const record: BridgeRecord = existing
          ? { ...existing, kind, endpoint, updatedAt: now }
          : { name, kind, endpoint, createdAt: now, updatedAt: now }

        this.bridges.set(name, record)
        this.pushEvent("info", `bridge upsert: ${name}`, record)
        return { id: req.id, ok: true, result: record }
      }

      case "bridge.remove": {
        const params = req.params as { name?: string } | undefined
        const name = params?.name?.trim()
        if (!name) {
          return { id: req.id, ok: false, error: { code: "BAD_PARAMS", message: "bridge.remove requires {name}" } }
        }
        const existed = this.bridges.delete(name)
        if (existed) this.pushEvent("warn", `bridge removed: ${name}`)
        return { id: req.id, ok: true, result: { removed: existed } }
      }

      case "market.offers.list": {
        const params = req.params as { bridge?: string; type?: string } | undefined
        const bridge = params?.bridge ?? "market"

        const q = params?.type ? `?type=${encodeURIComponent(params.type)}` : ""
        const resp = await this.marketFetchJson(bridge, `/api/market/offers${q}`, { method: "GET" })
        if (!resp.ok) {
          return { id: req.id, ok: false, error: { code: resp.code, message: resp.message, details: resp.details } }
        }
        return { id: req.id, ok: true, result: resp.data }
      }

      case "market.tasks.create": {
        const params = req.params as
          | {
              bridge?: string
              offerId: string
              manifestHash: string
              policyHash: string
              deadlineTs: number
              escrowAmount: number
              verifierQuorum?: number
              bundleRequirementsHash?: string
            }
          | undefined

        if (!params?.offerId || !params.manifestHash || !params.policyHash || !params.deadlineTs || params.escrowAmount === undefined) {
          return {
            id: req.id,
            ok: false,
            error: { code: "BAD_PARAMS", message: "market.tasks.create requires offerId, manifestHash, policyHash, deadlineTs, escrowAmount" },
          }
        }

        const bridge = params.bridge ?? "market"
        const body = {
          offer_id: params.offerId,
          manifest_hash: params.manifestHash,
          policy_hash: params.policyHash,
          bundle_requirements_hash: params.bundleRequirementsHash,
          deadline_ts: params.deadlineTs,
          escrow_amount: params.escrowAmount,
          verifier_quorum: params.verifierQuorum,
        }

        const resp = await this.marketFetchJson(bridge, "/api/market/tasks", { method: "POST", body: JSON.stringify(body) })
        if (!resp.ok) {
          return { id: req.id, ok: false, error: { code: resp.code, message: resp.message, details: resp.details } }
        }
        this.pushEvent("info", "market task created", resp.data)
        return { id: req.id, ok: true, result: resp.data }
      }

      case "market.tasks.get": {
        const params = req.params as { bridge?: string; taskId?: string } | undefined
        const bridge = params?.bridge ?? "market"
        const taskId = params?.taskId?.trim()
        if (!taskId) {
          return { id: req.id, ok: false, error: { code: "BAD_PARAMS", message: "market.tasks.get requires {taskId}" } }
        }

        const resp = await this.marketFetchJson(bridge, `/api/market/tasks/${encodeURIComponent(taskId)}`, { method: "GET" })
        if (!resp.ok) {
          return { id: req.id, ok: false, error: { code: resp.code, message: resp.message, details: resp.details } }
        }
        return { id: req.id, ok: true, result: resp.data }
      }

      case "market.tasks.wait": {
        const params = req.params as
          | { bridge?: string; taskId?: string; until?: string[]; timeoutMs?: number; pollMs?: number }
          | undefined

        const bridge = params?.bridge ?? "market"
        const taskId = params?.taskId?.trim()
        if (!taskId) {
          return { id: req.id, ok: false, error: { code: "BAD_PARAMS", message: "market.tasks.wait requires {taskId}" } }
        }

        const until = params?.until?.length ? params.until : ["verified", "settled"]
        const timeoutMs = params?.timeoutMs ?? 30_000
        const pollMs = params?.pollMs ?? 900

        const start = Date.now()
        let last: unknown = null

        while (Date.now() - start < timeoutMs) {
          const resp = await this.marketFetchJson(bridge, `/api/market/tasks/${encodeURIComponent(taskId)}`, { method: "GET" })
          if (!resp.ok) {
            return { id: req.id, ok: false, error: { code: resp.code, message: resp.message, details: resp.details } }
          }
          last = resp.data

          const status = (resp.data as any)?.status
          if (typeof status === "string" && until.includes(status)) {
            this.pushEvent("info", `market task reached status: ${status}`, { taskId })
            return { id: req.id, ok: true, result: resp.data }
          }

          await new Promise((r) => setTimeout(r, pollMs))
        }

        return { id: req.id, ok: false, error: { code: "TIMEOUT", message: `Timed out waiting for task ${taskId}` } }
      }

      case "market.tasks.watch": {
        const params = req.params as { bridge?: string; taskId?: string; pollMs?: number } | undefined
        const bridge = params?.bridge ?? "market"
        const taskId = params?.taskId?.trim()
        if (!taskId) {
          return { id: req.id, ok: false, error: { code: "BAD_PARAMS", message: "market.tasks.watch requires {taskId}" } }
        }

        if (this.watches.has(taskId)) {
          return { id: req.id, ok: true, result: { watching: true, taskId } }
        }

        const pollMs = params?.pollMs ?? 2000
        const interval = setInterval(() => {
          void (async () => {
            const resp = await this.marketFetchJson(bridge, `/api/market/tasks/${encodeURIComponent(taskId)}`, { method: "GET" })
            if (!resp.ok) {
              this.pushEvent("error", `market watch error (${taskId}): ${resp.message}`, resp.details)
              return
            }

            const status = (resp.data as any)?.status
            const w = this.watches.get(taskId)
            if (!w) return
            if (typeof status === "string" && status !== w.lastStatus) {
              w.lastStatus = status
              this.pushEvent("info", `market task status: ${taskId} → ${status}`, resp.data)
            }
          })().catch((err) => {
            this.pushEvent("error", `market watch exception (${taskId})`, err instanceof Error ? err.message : String(err))
          })
        }, pollMs)

        this.watches.set(taskId, { interval })
        this.pushEvent("info", `market watch started: ${taskId}`)
        return { id: req.id, ok: true, result: { watching: true, taskId } }
      }

      case "market.tasks.unwatch": {
        const params = req.params as { taskId?: string } | undefined
        const taskId = params?.taskId?.trim()
        if (!taskId) {
          return { id: req.id, ok: false, error: { code: "BAD_PARAMS", message: "market.tasks.unwatch requires {taskId}" } }
        }
        const w = this.watches.get(taskId)
        if (w) clearInterval(w.interval)
        const existed = this.watches.delete(taskId)
        if (existed) this.pushEvent("warn", `market watch stopped: ${taskId}`)
        return { id: req.id, ok: true, result: { watching: false, taskId } }
      }

      case "market.task.accept": {
        const params = req.params as
          | {
              bridge?: string
              taskId?: string
              receiptPath?: string
              receiptJson?: unknown
              bundlePath?: string
              requireVerified?: boolean
              includeCanonicalJson?: boolean
            }
          | undefined

        const bridge = params?.bridge ?? "market"
        const taskId = params?.taskId?.trim()
        if (!taskId) {
          return { id: req.id, ok: false, error: { code: "BAD_PARAMS", message: "market.task.accept requires {taskId}" } }
        }

        const requireVerified = params?.requireVerified ?? true

        const taskResp = await this.marketFetchJson(bridge, `/api/market/tasks/${encodeURIComponent(taskId)}`, { method: "GET" })
        if (!taskResp.ok) {
          return { id: req.id, ok: false, error: { code: taskResp.code, message: taskResp.message, details: taskResp.details } }
        }

        const task = taskResp.data as any
        const status = typeof task?.status === "string" ? task.status : "unknown"
        const receiptHash = typeof task?.receipt_hash === "string" ? task.receipt_hash : null

        if (requireVerified && status !== "verified" && status !== "settled") {
          return {
            id: req.id,
            ok: false,
            error: { code: "TASK_NOT_VERIFIED", message: `Task ${taskId} status is ${status}; require verified/settled` },
          }
        }

        if (!receiptHash) {
          return { id: req.id, ok: false, error: { code: "MISSING_RECEIPT_HASH", message: `Task ${taskId} has no receipt_hash` } }
        }

        // Load receipt JSON (file preferred for CLI/TUI ergonomics)
        let receipt: unknown
        let source: "file" | "inline"
        let receiptPath: string | undefined

        if (params?.receiptPath) {
          source = "file"
          receiptPath = params.receiptPath
          try {
            const text = await Bun.file(receiptPath).text()
            receipt = JSON.parse(text)
          } catch (err) {
            return { id: req.id, ok: false, error: { code: "BAD_RECEIPT_FILE", message: err instanceof Error ? err.message : String(err) } }
          }
        } else if (params?.receiptJson !== undefined) {
          source = "inline"
          receipt = params.receiptJson
        } else {
          return {
            id: req.id,
            ok: false,
            error: { code: "BAD_PARAMS", message: "market.task.accept requires receiptPath or receiptJson" },
          }
        }

        let canonicalJson: string
        let computedHash: string
        try {
          const computed = computeReceiptHash(receipt)
          canonicalJson = computed.canonicalJson
          computedHash = computed.receiptHash
        } catch (err) {
          return { id: req.id, ok: false, error: { code: "HASH_ERROR", message: err instanceof Error ? err.message : String(err) } }
        }

        const expected = normalizeHexHash(receiptHash)
        const actual = normalizeHexHash(computedHash)
        if (expected !== actual) {
          return {
            id: req.id,
            ok: false,
            error: {
              code: "RECEIPT_HASH_MISMATCH",
              message: `receiptHash mismatch (expected ${expected}, got ${actual})`,
            },
          }
        }

        // Optional bundle verification (sha256 of local bytes matches receipt.artifacts.bundle_hash)
        let bundle: AcceptedResult["bundle"] | undefined
        if (params?.bundlePath) {
          try {
            const bytes = new Uint8Array(await Bun.file(params.bundlePath).arrayBuffer())
            const hex = createHash("sha256").update(bytes).digest("hex")
            const computed = `0x${hex}`

            const expectedBundle = (receipt as any)?.artifacts?.bundle_hash
            if (typeof expectedBundle !== "string") {
              return {
                id: req.id,
                ok: false,
                error: { code: "MISSING_BUNDLE_HASH", message: "Receipt missing artifacts.bundle_hash (cannot verify bundle)" },
              }
            }

            const ok = normalizeHexHash(expectedBundle) === normalizeHexHash(computed)
            if (!ok) {
              return {
                id: req.id,
                ok: false,
                error: {
                  code: "BUNDLE_HASH_MISMATCH",
                  message: `bundle_hash mismatch (expected ${expectedBundle.toLowerCase()}, got ${computed.toLowerCase()})`,
                },
              }
            }

            bundle = {
              path: params.bundlePath,
              computedSha256: computed,
              expectedSha256: expectedBundle,
              ok: true,
            }
          } catch (err) {
            return { id: req.id, ok: false, error: { code: "BUNDLE_ERROR", message: err instanceof Error ? err.message : String(err) } }
          }
        }

        const record: AcceptedResult = {
          taskId,
          acceptedAt: Date.now(),
          status,
          receiptHash,
          receipt: {
            source,
            path: receiptPath,
            canonicalJson: params?.includeCanonicalJson ? canonicalJson : "",
            computedHash,
          },
          bundle,
          task,
        }

        this.accepted.set(taskId, record)
        this.pushEvent("info", `accepted result: ${taskId}`, { receiptHash })

        return {
          id: req.id,
          ok: true,
          result: {
            accepted: true,
            taskId,
            status,
            receiptHash,
            bundleOk: bundle?.ok ?? undefined,
            canonicalJson: params?.includeCanonicalJson ? canonicalJson : undefined,
          },
        }
      }

      case "market.accepted.list": {
        return { id: req.id, ok: true, result: Array.from(this.accepted.values()).map((r) => ({ ...r, receipt: { ...r.receipt, canonicalJson: "" } })) }
      }

      case "market.accepted.get": {
        const params = req.params as { taskId?: string } | undefined
        const taskId = params?.taskId?.trim()
        if (!taskId) {
          return { id: req.id, ok: false, error: { code: "BAD_PARAMS", message: "market.accepted.get requires {taskId}" } }
        }
        const rec = this.accepted.get(taskId)
        if (!rec) {
          return { id: req.id, ok: false, error: { code: "NOT_FOUND", message: `No accepted record for ${taskId}` } }
        }
        return { id: req.id, ok: true, result: { ...rec, receipt: { ...rec.receipt, canonicalJson: "" } } }
      }

      case "daemon.shutdown": {
        // Respond first, then stop.
        setTimeout(() => void this.stop(), 10)
        return { id: req.id, ok: true, result: { shuttingDown: true } }
      }

      default: {
        return {
          id: req.id,
          ok: false,
          error: { code: "METHOD_NOT_FOUND", message: `Unknown method: ${req.method}` },
        }
      }
    }
  }
}
