import { describe, it, expect, beforeEach, afterEach } from "bun:test"
import { mkdtemp, rm } from "fs/promises"
import { join } from "path"
import { tmpdir } from "os"

import { GliaDaemon, requestDaemon } from "../src/daemon"

describe("Market bridge (daemon)", () => {
  let daemon: GliaDaemon | null = null
  let socketDir: string | null = null
  let server: ReturnType<typeof Bun.serve> | null = null

  const prevApiKey = process.env.CYNTRA_API_KEY
  const prevKeyId = process.env.GLIA_KEYID

  beforeEach(async () => {
    socketDir = await mkdtemp(join(tmpdir(), "glia-market-"))

    process.env.CYNTRA_API_KEY = "testkey"
    process.env.GLIA_KEYID = "tester"

    let taskGetCalls = 0

    server = Bun.serve({
      port: 0,
      fetch: async (req: Request) => {
        const url = new URL(req.url)
        const auth = req.headers.get("authorization")
        if (auth !== "Bearer testkey") {
          return new Response(JSON.stringify({ detail: "Invalid API key" }), { status: 401, headers: { "content-type": "application/json" } })
        }

        if (url.pathname === "/api/market/offers" && req.method === "GET") {
          return new Response(
            JSON.stringify([
              {
                offer_id: "offer_test",
                owner: "tester",
                offer_type: "builder",
                price_model: "fixed",
                price: 123,
                min_stake: 0,
                sla_latency_seconds: 10,
                max_runtime_seconds: 3600,
                policy_hashes_allowed: [],
                status: "active",
                created_at: "now",
                updated_at: "now",
              },
            ]),
            { status: 200, headers: { "content-type": "application/json" } }
          )
        }

        if (url.pathname === "/api/market/tasks" && req.method === "POST") {
          const body = await req.json()
          return new Response(
            JSON.stringify({
              task_id: "task_test",
              offer_id: body.offer_id,
              requester: "tester",
              manifest_hash: body.manifest_hash,
              policy_hash: body.policy_hash,
              status: "open",
              escrow_amount: body.escrow_amount,
              receipt_hash: null,
              created_at: "now",
              deadline_ts: body.deadline_ts,
              claimer: null,
            }),
            { status: 201, headers: { "content-type": "application/json" } }
          )
        }

        if (url.pathname === "/api/market/tasks/task_test" && req.method === "GET") {
          taskGetCalls++
          const status = taskGetCalls >= 3 ? "verified" : "open"
          return new Response(
            JSON.stringify({
              task_id: "task_test",
              offer_id: "offer_test",
              requester: "tester",
              manifest_hash: "0x" + "a".repeat(64),
              policy_hash: "0x" + "b".repeat(64),
              status,
              escrow_amount: 0,
              receipt_hash: status === "verified" ? "0x" + "c".repeat(64) : null,
              created_at: "now",
              deadline_ts: Math.floor(Date.now() / 1000) + 3600,
              claimer: null,
            }),
            { status: 200, headers: { "content-type": "application/json" } }
          )
        }

        return new Response(JSON.stringify({ detail: "not found" }), { status: 404, headers: { "content-type": "application/json" } })
      },
    })

    const socketPath = join(socketDir, "glia.sock")
    daemon = new GliaDaemon({ socketPath, version: "test" })
    await daemon.start()

    const baseUrl = `http://127.0.0.1:${server.port}`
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

  it("lists offers via market bridge", async () => {
    const socketPath = join(socketDir!, "glia.sock")
    const resp = await requestDaemon("market.offers.list", { bridge: "market" }, { socketPath, timeoutMs: 800 })
    expect(resp.ok).toBe(true)
    if (resp.ok) expect((resp.result as any[]).length).toBe(1)
  })

  it("creates a task and waits for verified", async () => {
    const socketPath = join(socketDir!, "glia.sock")

    const create = await requestDaemon(
      "market.tasks.create",
      {
        bridge: "market",
        offerId: "offer_test",
        manifestHash: "0x" + "a".repeat(64),
        policyHash: "0x" + "b".repeat(64),
        deadlineTs: Math.floor(Date.now() / 1000) + 3600,
        escrowAmount: 0,
      },
      { socketPath, timeoutMs: 800 }
    )
    expect(create.ok).toBe(true)

    const wait = await requestDaemon(
      "market.tasks.wait",
      { bridge: "market", taskId: "task_test", until: ["verified"], timeoutMs: 5000, pollMs: 20 },
      { socketPath, timeoutMs: 7000 }
    )
    expect(wait.ok).toBe(true)
    if (wait.ok) expect((wait.result as any).status).toBe("verified")
  })

  it("watches a task and emits events", async () => {
    const socketPath = join(socketDir!, "glia.sock")
    const watch = await requestDaemon(
      "market.tasks.watch",
      { bridge: "market", taskId: "task_test", pollMs: 25 },
      { socketPath, timeoutMs: 800 }
    )
    expect(watch.ok).toBe(true)

    await new Promise((r) => setTimeout(r, 250))

    const events = await requestDaemon("events.list", undefined, { socketPath, timeoutMs: 800 })
    expect(events.ok).toBe(true)
    if (events.ok) {
      const msgs = (events.result as any[]).map((e) => String(e.message ?? ""))
      expect(msgs.some((m) => m.includes("market watch started"))).toBe(true)
      expect(msgs.some((m) => m.includes("market task status"))).toBe(true)
    }

    const unwatch = await requestDaemon("market.tasks.unwatch", { taskId: "task_test" }, { socketPath, timeoutMs: 800 })
    expect(unwatch.ok).toBe(true)
  })
})

