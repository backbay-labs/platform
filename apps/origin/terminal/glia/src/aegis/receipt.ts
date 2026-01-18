/**
 * Aegis Receipt Generation (MVA Format)
 *
 * Implements the Minimum Viable Attestation (MVA) receipt format
 * for Providence listings and artifact signing.
 */

import { sha256 } from "@noble/hashes/sha256"
import { bytesToHex } from "@noble/hashes/utils"
import { sign } from "./keys"

/**
 * Minimum Viable Receipt - the core attestation format.
 */
export interface MinimumViableReceipt {
  /** Schema version */
  version: "1.0"
  /** Receipt type */
  type: "providence_listing" | "artifact_sign" | "attestation"

  // Identity
  /** Unique receipt ID */
  receipt_id: string
  /** Signer's Aegis node ID */
  signer_node_id: string
  /** Signer's public key (hex) */
  signer_public_key: string

  // Content
  /** SHA-256 hash of artifact content */
  artifact_hash: string
  /** URI where artifact is stored (optional) */
  artifact_uri?: string
  /** Original filename */
  artifact_name: string
  /** File size in bytes */
  artifact_size: number
  /** SHA-256 hash of metadata JSON (optional) */
  metadata_hash?: string

  // Timestamp
  /** ISO 8601 timestamp when signed */
  signed_at: string

  // Signature (computed over canonical JSON of above fields)
  /** Ed25519 signature in hex */
  signature: string
}

/**
 * Receipt creation options.
 */
export interface CreateReceiptOptions {
  /** Receipt type */
  type: MinimumViableReceipt["type"]
  /** Signer's node ID */
  signer_node_id: string
  /** Signer's public key (hex) */
  signer_public_key: string
  /** Artifact content (raw bytes) */
  artifact: Uint8Array
  /** Artifact filename */
  artifact_name: string
  /** Artifact URI (optional) */
  artifact_uri?: string
  /** Additional metadata (optional) */
  metadata?: Record<string, unknown>
  /** Signer's private key (hex) */
  private_key: string
}

/**
 * Signed receipt with computed receipt hash.
 */
export interface SignedReceipt {
  /** The complete receipt */
  receipt: MinimumViableReceipt
  /** SHA-256 hash of canonical receipt JSON */
  receipt_hash: string
  /** Canonical JSON representation */
  canonical_json: string
}

/**
 * Generate a unique receipt ID.
 */
function generateReceiptId(): string {
  const timestamp = Date.now().toString(36)
  const random = Math.random().toString(36).substring(2, 10)
  return `rcpt_${timestamp}_${random}`
}

/**
 * Compute SHA-256 hash of data.
 */
export function computeHash(data: Uint8Array): string {
  return bytesToHex(sha256(data))
}

/**
 * Convert object to canonical JSON (sorted keys, no whitespace).
 */
export function toCanonicalJson(obj: Record<string, unknown>): string {
  return JSON.stringify(obj, Object.keys(obj).sort())
}

/**
 * Compute the signable payload from receipt fields.
 * This excludes the signature field.
 */
function getSignablePayload(receipt: Omit<MinimumViableReceipt, "signature">): string {
  // Create a clean object with sorted keys for canonical JSON
  const payload: Record<string, unknown> = {}

  // Add fields in sorted order
  payload.artifact_hash = receipt.artifact_hash
  payload.artifact_name = receipt.artifact_name
  payload.artifact_size = receipt.artifact_size
  if (receipt.artifact_uri) {
    payload.artifact_uri = receipt.artifact_uri
  }
  if (receipt.metadata_hash) {
    payload.metadata_hash = receipt.metadata_hash
  }
  payload.receipt_id = receipt.receipt_id
  payload.signed_at = receipt.signed_at
  payload.signer_node_id = receipt.signer_node_id
  payload.signer_public_key = receipt.signer_public_key
  payload.type = receipt.type
  payload.version = receipt.version

  return toCanonicalJson(payload)
}

/**
 * Create and sign a Minimum Viable Receipt.
 */
export async function createReceipt(options: CreateReceiptOptions): Promise<SignedReceipt> {
  const now = new Date().toISOString()
  const receiptId = generateReceiptId()

  // Compute artifact hash
  const artifactHash = computeHash(options.artifact)

  // Compute metadata hash if provided
  let metadataHash: string | undefined
  if (options.metadata) {
    const metadataJson = toCanonicalJson(options.metadata as Record<string, unknown>)
    metadataHash = computeHash(new TextEncoder().encode(metadataJson))
  }

  // Build receipt without signature
  const unsignedReceipt: Omit<MinimumViableReceipt, "signature"> = {
    version: "1.0",
    type: options.type,
    receipt_id: receiptId,
    signer_node_id: options.signer_node_id,
    signer_public_key: options.signer_public_key,
    artifact_hash: artifactHash,
    artifact_name: options.artifact_name,
    artifact_size: options.artifact.length,
    signed_at: now,
  }

  if (options.artifact_uri) {
    unsignedReceipt.artifact_uri = options.artifact_uri
  }
  if (metadataHash) {
    unsignedReceipt.metadata_hash = metadataHash
  }

  // Create signable payload
  const signablePayload = getSignablePayload(unsignedReceipt)
  const signableBytes = new TextEncoder().encode(signablePayload)

  // Sign the payload
  const signature = await sign(signableBytes, options.private_key)

  // Build complete receipt
  const receipt: MinimumViableReceipt = {
    ...unsignedReceipt,
    signature,
  }

  // Compute receipt hash (over the full receipt including signature)
  const canonicalJson = toCanonicalJson(receipt as unknown as Record<string, unknown>)
  const receiptHash = computeHash(new TextEncoder().encode(canonicalJson))

  return {
    receipt,
    receipt_hash: receiptHash,
    canonical_json: canonicalJson,
  }
}

/**
 * Verify a receipt's signature.
 */
export async function verifyReceipt(receipt: MinimumViableReceipt): Promise<boolean> {
  const { verify } = await import("./keys")

  // Extract signature and rebuild signable payload
  const { signature, ...unsignedFields } = receipt
  const signablePayload = getSignablePayload(unsignedFields as Omit<MinimumViableReceipt, "signature">)
  const signableBytes = new TextEncoder().encode(signablePayload)

  // Verify signature
  return verify(signableBytes, signature, receipt.signer_public_key)
}

/**
 * Compute the receipt hash from a receipt object.
 */
export function computeReceiptHash(receipt: MinimumViableReceipt): string {
  const canonicalJson = toCanonicalJson(receipt as unknown as Record<string, unknown>)
  return computeHash(new TextEncoder().encode(canonicalJson))
}
