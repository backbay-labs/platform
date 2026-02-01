/**
 * receiptHash computation
 *
 * `receiptHash` = sha256( canonical_json(receipt) ) as 0x-prefixed hex.
 */

import { createHash } from "node:crypto"
import { canonicalize } from "./canonical"

export interface ReceiptHashResult {
  canonicalJson: string
  receiptHash: `0x${string}`
}

export function computeReceiptHash(receipt: unknown): ReceiptHashResult {
  const canonicalJson = canonicalize(receipt)
  const bytes = new TextEncoder().encode(canonicalJson)
  const hex = createHash("sha256").update(bytes).digest("hex")
  return { canonicalJson, receiptHash: `0x${hex}` }
}

export function normalizeHexHash(hash: string): string {
  const trimmed = hash.trim()
  return trimmed.toLowerCase()
}

