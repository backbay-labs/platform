/**
 * Aegis Module Tests
 *
 * Tests for Ed25519 key generation, node_id derivation, storage, and receipts.
 */

import { describe, test, expect } from "bun:test"
import {
  generateKeypair,
  derivePublicKey,
  computeNodeId,
  sign,
  verify,
  isValidPrivateKey,
  isValidPublicKey,
} from "../src/aegis/keys"
import {
  createReceipt,
  verifyReceipt,
  computeReceiptHash,
  computeHash,
  toCanonicalJson,
  type MinimumViableReceipt,
} from "../src/aegis/receipt"

describe("aegis/keys", () => {
  test("generateKeypair creates valid keypair", async () => {
    const keypair = await generateKeypair()

    expect(keypair.privateKey).toBeDefined()
    expect(keypair.publicKey).toBeDefined()
    expect(keypair.privateKey).toHaveLength(64) // 32 bytes as hex
    expect(keypair.publicKey).toHaveLength(64) // 32 bytes as hex
    expect(isValidPrivateKey(keypair.privateKey)).toBe(true)
    expect(isValidPublicKey(keypair.publicKey)).toBe(true)
  })

  test("derivePublicKey matches generated public key", async () => {
    const keypair = await generateKeypair()
    const derivedPublic = await derivePublicKey(keypair.privateKey)

    expect(derivedPublic).toBe(keypair.publicKey)
  })

  test("computeNodeId returns first 16 bytes of SHA256(publicKey)", async () => {
    const keypair = await generateKeypair()
    const nodeId = computeNodeId(keypair.publicKey)

    expect(nodeId).toHaveLength(32) // 16 bytes as hex
    expect(/^[0-9a-f]+$/.test(nodeId)).toBe(true)
  })

  test("sign and verify work correctly", async () => {
    const keypair = await generateKeypair()
    const message = new TextEncoder().encode("Hello, Aegis!")

    const signature = await sign(message, keypair.privateKey)
    expect(signature).toHaveLength(128) // 64 bytes as hex

    const isValid = await verify(message, signature, keypair.publicKey)
    expect(isValid).toBe(true)

    // Tampered message should fail
    const tamperedMessage = new TextEncoder().encode("Hello, Aegis?")
    const isInvalid = await verify(tamperedMessage, signature, keypair.publicKey)
    expect(isInvalid).toBe(false)
  })

  test("isValidPrivateKey validates correctly", () => {
    expect(isValidPrivateKey("a".repeat(64))).toBe(true)
    expect(isValidPrivateKey("0123456789abcdef".repeat(4))).toBe(true)
    expect(isValidPrivateKey("a".repeat(63))).toBe(false) // Too short
    expect(isValidPrivateKey("a".repeat(65))).toBe(false) // Too long
    expect(isValidPrivateKey("g".repeat(64))).toBe(false) // Invalid hex
  })

  test("isValidPublicKey validates correctly", () => {
    expect(isValidPublicKey("b".repeat(64))).toBe(true)
    expect(isValidPublicKey("b".repeat(63))).toBe(false)
  })

  test("multiple keypairs have unique node_ids", async () => {
    const keypairs = await Promise.all([
      generateKeypair(),
      generateKeypair(),
      generateKeypair(),
    ])

    const nodeIds = keypairs.map((kp) => computeNodeId(kp.publicKey))
    const uniqueNodeIds = new Set(nodeIds)

    expect(uniqueNodeIds.size).toBe(3)
  })
})

describe("aegis/receipt", () => {
  test("createReceipt generates valid MVA receipt", async () => {
    const keypair = await generateKeypair()
    const nodeId = computeNodeId(keypair.publicKey)
    const artifact = new TextEncoder().encode("Hello, Providence!")

    const result = await createReceipt({
      type: "artifact_sign",
      signer_node_id: nodeId,
      signer_public_key: keypair.publicKey,
      artifact,
      artifact_name: "test.txt",
      private_key: keypair.privateKey,
    })

    expect(result.receipt.version).toBe("1.0")
    expect(result.receipt.type).toBe("artifact_sign")
    expect(result.receipt.signer_node_id).toBe(nodeId)
    expect(result.receipt.signer_public_key).toBe(keypair.publicKey)
    expect(result.receipt.artifact_name).toBe("test.txt")
    expect(result.receipt.artifact_size).toBe(artifact.length)
    expect(result.receipt.artifact_hash).toHaveLength(64) // SHA-256 hex
    expect(result.receipt.signature).toHaveLength(128) // Ed25519 signature hex
    expect(result.receipt.receipt_id).toMatch(/^rcpt_/)
    expect(result.receipt_hash).toHaveLength(64) // SHA-256 hex
  })

  test("verifyReceipt validates signature", async () => {
    const keypair = await generateKeypair()
    const nodeId = computeNodeId(keypair.publicKey)
    const artifact = new TextEncoder().encode("Test artifact content")

    const result = await createReceipt({
      type: "providence_listing",
      signer_node_id: nodeId,
      signer_public_key: keypair.publicKey,
      artifact,
      artifact_name: "listing.yaml",
      private_key: keypair.privateKey,
    })

    const isValid = await verifyReceipt(result.receipt)
    expect(isValid).toBe(true)
  })

  test("verifyReceipt rejects tampered receipt", async () => {
    const keypair = await generateKeypair()
    const nodeId = computeNodeId(keypair.publicKey)
    const artifact = new TextEncoder().encode("Original content")

    const result = await createReceipt({
      type: "artifact_sign",
      signer_node_id: nodeId,
      signer_public_key: keypair.publicKey,
      artifact,
      artifact_name: "file.txt",
      private_key: keypair.privateKey,
    })

    // Tamper with the receipt
    const tampered = { ...result.receipt, artifact_name: "tampered.txt" }
    const isValid = await verifyReceipt(tampered)
    expect(isValid).toBe(false)
  })

  test("computeReceiptHash is deterministic", async () => {
    const keypair = await generateKeypair()
    const nodeId = computeNodeId(keypair.publicKey)
    const artifact = new TextEncoder().encode("Content")

    const result = await createReceipt({
      type: "artifact_sign",
      signer_node_id: nodeId,
      signer_public_key: keypair.publicKey,
      artifact,
      artifact_name: "file.txt",
      private_key: keypair.privateKey,
    })

    const hash1 = computeReceiptHash(result.receipt)
    const hash2 = computeReceiptHash(result.receipt)
    expect(hash1).toBe(hash2)
    expect(hash1).toBe(result.receipt_hash)
  })

  test("computeHash produces SHA-256", () => {
    const data = new TextEncoder().encode("test")
    const hash = computeHash(data)
    expect(hash).toHaveLength(64) // 32 bytes as hex
    // Known SHA-256 of "test"
    expect(hash).toBe("9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08")
  })

  test("toCanonicalJson sorts keys alphabetically", () => {
    const obj = { z: 1, a: 2, m: 3 }
    const json = toCanonicalJson(obj)
    expect(json).toBe('{"a":2,"m":3,"z":1}')
  })

  test("receipt with metadata includes metadata_hash", async () => {
    const keypair = await generateKeypair()
    const nodeId = computeNodeId(keypair.publicKey)
    const artifact = new TextEncoder().encode("Artifact")

    const result = await createReceipt({
      type: "providence_listing",
      signer_node_id: nodeId,
      signer_public_key: keypair.publicKey,
      artifact,
      artifact_name: "listing.sigma",
      artifact_uri: "ipfs://Qm123",
      metadata: { severity: "high", mitre: ["T1071"] },
      private_key: keypair.privateKey,
    })

    expect(result.receipt.artifact_uri).toBe("ipfs://Qm123")
    expect(result.receipt.metadata_hash).toBeDefined()
    expect(result.receipt.metadata_hash).toHaveLength(64)
  })

  test("different artifacts produce different hashes", async () => {
    const keypair = await generateKeypair()
    const nodeId = computeNodeId(keypair.publicKey)

    const result1 = await createReceipt({
      type: "artifact_sign",
      signer_node_id: nodeId,
      signer_public_key: keypair.publicKey,
      artifact: new TextEncoder().encode("File A"),
      artifact_name: "a.txt",
      private_key: keypair.privateKey,
    })

    const result2 = await createReceipt({
      type: "artifact_sign",
      signer_node_id: nodeId,
      signer_public_key: keypair.publicKey,
      artifact: new TextEncoder().encode("File B"),
      artifact_name: "b.txt",
      private_key: keypair.privateKey,
    })

    expect(result1.receipt.artifact_hash).not.toBe(result2.receipt.artifact_hash)
    expect(result1.receipt_hash).not.toBe(result2.receipt_hash)
  })
})
