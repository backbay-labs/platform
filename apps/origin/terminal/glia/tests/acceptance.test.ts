import { describe, it, expect, beforeEach, afterEach } from "bun:test"
import { mkdtemp, rm, writeFile } from "fs/promises"
import { join } from "path"
import { tmpdir } from "os"
import { createHash } from "node:crypto"

import { GliaDaemon, requestDaemon } from "../src/daemon"
import { computeReceiptHash } from "../src/trust"

describe("Secure receive (market.task.accept)", () => {
  let daemon: GliaDaemon | null = null
  let socketDir: string | null = null
  let server: ReturnType<typeof Bun.serve> | null = null
  let baseUrl: string = ""
  let socketPath: string = ""

  const prevApiKey = process.env.CYNTRA_API_KEY
  const prevKeyId = process.env.GLIA_KEYID

  let taskStatus: "verified" | "settled" | "completed" = "verified"
  let expectedReceiptHash: string = ""

  beforeEach(async () => {
    socketDir = await mkdtemp(join(tmpdir(), "glia-accept-"))
    socketPath = join(socketDir, "glia.sock")

    process.env.CYNTRA_API_KEY = "testkey"
    process.env.GLIA_KEYID = "tester"

    // Default receipt (will be written by tests; hash set per test)
    expectedReceiptHash = "0x" + "0".repeat(64)
    taskStatus = "verified"

    server = Bun.serve({
      port: 0,
      fetch: async (req: Request) => {
        const url = new URL(req.url)
        const auth = req.headers.get("authorization")
        if (auth !== "Bearer testkey") {
          return new Response(JSON.stringify({ detail: "Invalid API key" }), {
            status: 401,
            headers: { "content-type": "application/json" },
          })
        }

        if (url.pathname.startsWith("/api/market/tasks/") && req.method === "GET") {
          const taskId = url.pathname.split("/").pop() ?? "task"
          return new Response(
            JSON.stringify({
              task_id: taskId,
              offer_id: "offer_test",
              requester: "tester",
              manifest_hash: "0x" + "a".repeat(64),
              policy_hash: "0x" + "b".repeat(64),
              status: taskStatus,
              escrow_amount: 0,
              receipt_hash: expectedReceiptHash,
              created_at: "now",
              deadline_ts: Math.floor(Date.now() / 1000) + 3600,
              claimer: null,
              bundle_uri: "file://bundle.bin",
            }),
            { status: 200, headers: { "content-type": "application/json" } }
          )
        }

        return new Response(JSON.stringify({ detail: "not found" }), {
          status: 404,
          headers: { "content-type": "application/json" },
        })
      },
    })

    baseUrl = `http://127.0.0.1:${server.port}`

    daemon = new GliaDaemon({ socketPath, version: "test" })
    await daemon.start()

    const upsert = await requestDaemon(
      "bridge.upsert",
      { name: "market", kind: "market.http", endpoint: baseUrl },
      { socketPath, timeoutMs: 500 }
    )
    expect(upsert.ok).toBe(true)
  })

  afterEach(async () => {
    if (daemon) await daemon.stop()
    daemon = null

    if (server) server.stop(true)
    server = null

    if (socketDir) await rm(socketDir, { recursive: true, force: true })
    socketDir = null

    process.env.CYNTRA_API_KEY = prevApiKey
    process.env.GLIA_KEYID = prevKeyId
  })

  it("accepts only when verified and receiptHash matches", async () => {
    const bundleBytes = new TextEncoder().encode("bundle-bytes")
    const bundleSha = createHash("sha256").update(bundleBytes).digest("hex")
    const bundleHash = `0x${bundleSha}`

    const receipt = {
      version: "2.0.0",
      receipt_id: "legacy-ui-123",
      universe: { id: "cyntra-fab", name: "Cyntra Fab" },
      world: { id: "outora-library", name: "Outora Library", version: "1.0.0" },
      run: {
        id: "run-accept-001",
        timestamp: "2026-01-16T00:00:00Z",
        git_sha: "0123456789abcdef0123456789abcdef01234567",
        toolchain: "codex",
      },
      artifacts: {
        manifest_hash: "0x" + "a".repeat(64),
        bundle_hash: bundleHash,
      },
      verdict: { passed: true, risk_classification: "low", scores: { overall: 1, details: 0.1 } },
      provenance: { kernel_version: "0.0.0", provider: "local", policy_hash: "0x" + "f".repeat(64), violations: [] },
    }

    const computed = computeReceiptHash(receipt)
    expectedReceiptHash = computed.receiptHash
    taskStatus = "verified"

    const receiptPath = join(socketDir!, "receipt.json")
    const bundlePath = join(socketDir!, "bundle.bin")
    await writeFile(receiptPath, JSON.stringify(receipt), "utf8")
    await writeFile(bundlePath, bundleBytes)

    const resp = await requestDaemon(
      "market.task.accept",
      { bridge: "market", taskId: "task_ok", receiptPath, bundlePath },
      { socketPath, timeoutMs: 2000 }
    )

    expect(resp.ok).toBe(true)
    if (resp.ok) {
      expect((resp.result as any).accepted).toBe(true)
      expect((resp.result as any).receiptHash).toBe(expectedReceiptHash)
    }

    const accepted = await requestDaemon("market.accepted.get", { taskId: "task_ok" }, { socketPath, timeoutMs: 500 })
    expect(accepted.ok).toBe(true)
  })

  it("rejects if task is not verified/settled", async () => {
    expectedReceiptHash = "0x" + "1".repeat(64)
    taskStatus = "completed"

    const receiptPath = join(socketDir!, "receipt.json")
    await writeFile(receiptPath, JSON.stringify({ hello: "world" }), "utf8")

    const resp = await requestDaemon(
      "market.task.accept",
      { bridge: "market", taskId: "task_unverified", receiptPath },
      { socketPath, timeoutMs: 2000 }
    )

    expect(resp.ok).toBe(false)
    if (!resp.ok) expect(resp.error.code).toBe("TASK_NOT_VERIFIED")
  })

  it("rejects if receiptHash does not match", async () => {
    // Task advertises some receiptHash, but receipt file hashes to something else.
    expectedReceiptHash = "0x" + "2".repeat(64)
    taskStatus = "verified"

    const receiptPath = join(socketDir!, "receipt.json")
    await writeFile(receiptPath, JSON.stringify({ not: "the expected receipt" }), "utf8")

    const resp = await requestDaemon(
      "market.task.accept",
      { bridge: "market", taskId: "task_mismatch", receiptPath },
      { socketPath, timeoutMs: 2000 }
    )

    expect(resp.ok).toBe(false)
    if (!resp.ok) expect(resp.error.code).toBe("RECEIPT_HASH_MISMATCH")
  })

  it("rejects if bundle bytes do not match receipt.artifacts.bundle_hash", async () => {
    const receipt = {
      artifacts: {
        bundle_hash: "0x" + "3".repeat(64),
      },
    }
    const computed = computeReceiptHash(receipt)
    expectedReceiptHash = computed.receiptHash
    taskStatus = "verified"

    const receiptPath = join(socketDir!, "receipt.json")
    const bundlePath = join(socketDir!, "bundle.bin")
    await writeFile(receiptPath, JSON.stringify(receipt), "utf8")
    await writeFile(bundlePath, new TextEncoder().encode("wrong-bundle"))

    const resp = await requestDaemon(
      "market.task.accept",
      { bridge: "market", taskId: "task_bundle_mismatch", receiptPath, bundlePath },
      { socketPath, timeoutMs: 2000 }
    )

    expect(resp.ok).toBe(false)
    if (!resp.ok) expect(resp.error.code).toBe("BUNDLE_HASH_MISMATCH")
  })
})

