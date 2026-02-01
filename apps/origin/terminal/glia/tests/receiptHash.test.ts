import { describe, it, expect } from "bun:test"
import { readFile } from "fs/promises"
import { dirname, resolve } from "path"
import { fileURLToPath } from "url"

import { computeReceiptHash } from "../src/trust"

describe("receiptHash conformance (Glia)", () => {
  it("matches the shared v2 receiptHash vector", async () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const repoRoot = resolve(here, "../../../../..")

    const vectorPath = resolve(repoRoot, "docs/architecture/test-vectors/run-receipt-v2.vector.json")
    const expectedPath = resolve(repoRoot, "docs/architecture/test-vectors/run-receipt-v2.expected.json")

    const vector = JSON.parse(await readFile(vectorPath, "utf8"))
    const expected = JSON.parse(await readFile(expectedPath, "utf8"))

    const computed = computeReceiptHash(vector)
    expect(computed.canonicalJson).toBe(expected.canonical_json)
    expect(computed.receiptHash).toBe(expected.receipt_hash_sha256)
  })
})

