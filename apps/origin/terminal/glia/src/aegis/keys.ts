/**
 * Aegis Ed25519 Key Management
 *
 * Generates and manages Ed25519 keypairs for Aegis node identity.
 * Uses @noble/ed25519 for cryptographic operations.
 */

import * as ed from "@noble/ed25519"
import { sha512 } from "@noble/hashes/sha512"
import { sha256 } from "@noble/hashes/sha256"
import { bytesToHex, hexToBytes } from "@noble/hashes/utils"

// Configure ed25519 to use sha512 (required for @noble/ed25519 v2.x)
ed.etc.sha512Sync = (...m) => sha512(ed.etc.concatBytes(...m))

/**
 * Aegis keypair structure.
 */
export interface AegisKeypair {
  /** Private key as hex string (64 hex chars = 32 bytes) */
  privateKey: string
  /** Public key as hex string (64 hex chars = 32 bytes) */
  publicKey: string
}

/**
 * Generate a new Ed25519 keypair.
 */
export async function generateKeypair(): Promise<AegisKeypair> {
  // Generate 32 random bytes for private key
  const privateKeyBytes = ed.utils.randomPrivateKey()
  const publicKeyBytes = await ed.getPublicKeyAsync(privateKeyBytes)

  return {
    privateKey: bytesToHex(privateKeyBytes),
    publicKey: bytesToHex(publicKeyBytes),
  }
}

/**
 * Derive public key from private key.
 */
export async function derivePublicKey(privateKeyHex: string): Promise<string> {
  const privateKeyBytes = hexToBytes(privateKeyHex)
  const publicKeyBytes = await ed.getPublicKeyAsync(privateKeyBytes)
  return bytesToHex(publicKeyBytes)
}

/**
 * Compute node_id from public key.
 * node_id = first 16 bytes of SHA-256(public_key) as hex (32 hex chars)
 */
export function computeNodeId(publicKeyHex: string): string {
  const publicKeyBytes = hexToBytes(publicKeyHex)
  const hash = sha256(publicKeyBytes)
  // Take first 16 bytes (32 hex chars)
  const nodeIdBytes = hash.slice(0, 16)
  return bytesToHex(nodeIdBytes)
}

/**
 * Sign a message with the private key.
 */
export async function sign(
  message: Uint8Array,
  privateKeyHex: string
): Promise<string> {
  const privateKeyBytes = hexToBytes(privateKeyHex)
  const signature = await ed.signAsync(message, privateKeyBytes)
  return bytesToHex(signature)
}

/**
 * Verify a signature.
 */
export async function verify(
  message: Uint8Array,
  signatureHex: string,
  publicKeyHex: string
): Promise<boolean> {
  const signatureBytes = hexToBytes(signatureHex)
  const publicKeyBytes = hexToBytes(publicKeyHex)
  return ed.verifyAsync(signatureBytes, message, publicKeyBytes)
}

/**
 * Validate a hex string represents a valid key.
 */
export function isValidHexKey(hex: string, expectedLength: number): boolean {
  if (typeof hex !== "string") return false
  if (hex.length !== expectedLength * 2) return false
  return /^[0-9a-fA-F]+$/.test(hex)
}

/**
 * Validate private key format.
 */
export function isValidPrivateKey(privateKeyHex: string): boolean {
  return isValidHexKey(privateKeyHex, 32)
}

/**
 * Validate public key format.
 */
export function isValidPublicKey(publicKeyHex: string): boolean {
  return isValidHexKey(publicKeyHex, 32)
}
