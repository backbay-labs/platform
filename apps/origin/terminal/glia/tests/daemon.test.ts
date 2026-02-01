import { describe, it, expect } from "bun:test"
import { mkdtemp, rm } from "fs/promises"
import { join } from "path"
import { tmpdir } from "os"

import { GliaDaemon, requestDaemon } from "../src/daemon"

describe("Glia Daemon", () => {
  it("should start, answer health, and manage bridges", async () => {
    const dir = await mkdtemp(join(tmpdir(), "glia-daemon-"))
    const socketPath = join(dir, "glia.sock")

    const daemon = new GliaDaemon({ socketPath, version: "test" })
    await daemon.start()

    const health = await requestDaemon("health", undefined, { socketPath, timeoutMs: 500 })
    expect(health.ok).toBe(true)

    const listEmpty = await requestDaemon("bridge.list", undefined, { socketPath, timeoutMs: 500 })
    expect(listEmpty.ok).toBe(true)
    if (listEmpty.ok) expect(listEmpty.result).toEqual([])

    const upsert = await requestDaemon(
      "bridge.upsert",
      { name: "local", kind: "aegisnet", endpoint: "/tmp/aegisnet.sock" },
      { socketPath, timeoutMs: 500 }
    )
    expect(upsert.ok).toBe(true)

    const list = await requestDaemon("bridge.list", undefined, { socketPath, timeoutMs: 500 })
    expect(list.ok).toBe(true)
    if (list.ok) expect((list.result as any[]).length).toBe(1)

    await daemon.stop()
    await rm(dir, { recursive: true, force: true })
  })
})

