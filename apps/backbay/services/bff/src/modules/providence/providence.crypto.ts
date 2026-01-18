/**
 * Providence Cryptographic Verification
 *
 * Ed25519 signature verification for MVA receipts.
 * References the Aegis CLI implementation for canonical JSON and hashing.
 *
 * Compatible with @noble/ed25519 v1.7.x API.
 */
import { verify } from "@noble/ed25519";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils";
import type { MinimumViableReceipt } from "./providence.dto";

/**
 * Convert object to canonical JSON (sorted keys, no whitespace).
 * This matches the Aegis CLI implementation exactly.
 */
export function toCanonicalJson(obj: unknown): string {
  return JSON.stringify(obj, (_, value) => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return Object.keys(value)
        .sort()
        .reduce(
          (sorted, key) => {
            sorted[key] = value[key];
            return sorted;
          },
          {} as Record<string, unknown>
        );
    }
    return value;
  });
}

/**
 * Compute SHA-256 hash of a string and return as hex.
 */
export function computeHash(data: string): string {
  const bytes = new TextEncoder().encode(data);
  return bytesToHex(sha256(bytes));
}

/**
 * Compute SHA-256 hash of binary data and return as hex.
 */
export function computeHashBytes(data: Uint8Array): string {
  return bytesToHex(sha256(data));
}

/**
 * Result of signature verification.
 */
export interface VerificationResult {
  valid: boolean;
  error?: string;
}

/**
 * Get the signable payload from a receipt.
 * This excludes the signature field and uses sorted keys for canonical JSON.
 */
function getSignablePayload(
  receipt: Omit<MinimumViableReceipt, "signature">
): string {
  // Create a clean object with sorted keys for canonical JSON
  const payload: Record<string, unknown> = {};

  // Add fields in sorted order (matching Aegis CLI implementation)
  payload.artifact_hash = receipt.artifact_hash;
  payload.artifact_name = receipt.artifact_name;
  payload.artifact_size = receipt.artifact_size;
  if (receipt.artifact_uri) {
    payload.artifact_uri = receipt.artifact_uri;
  }
  if (receipt.metadata_hash) {
    payload.metadata_hash = receipt.metadata_hash;
  }
  payload.receipt_id = receipt.receipt_id;
  payload.signed_at = receipt.signed_at;
  payload.signer_node_id = receipt.signer_node_id;
  payload.signer_public_key = receipt.signer_public_key;
  payload.type = receipt.type;
  payload.version = receipt.version;

  return JSON.stringify(payload, Object.keys(payload).sort());
}

/**
 * Verify a receipt's Ed25519 signature.
 *
 * The signature is verified against the canonical JSON of the receipt
 * (excluding the signature field), using the public key embedded in the receipt.
 */
export async function verifyReceiptSignature(
  receipt: MinimumViableReceipt
): Promise<VerificationResult> {
  try {
    // Extract signature and create unsigned receipt for verification
    const { signature, ...unsignedReceipt } = receipt;

    // Build the signable payload (matching Aegis CLI implementation)
    const signablePayload = getSignablePayload(unsignedReceipt);
    const message = new TextEncoder().encode(signablePayload);

    const signatureBytes = hexToBytes(signature);
    const publicKeyBytes = hexToBytes(receipt.signer_public_key);

    // @noble/ed25519 v1.7.x: verify(signature, message, publicKey) returns Promise<boolean>
    const isValid = await verify(signatureBytes, message, publicKeyBytes);

    if (!isValid) {
      return { valid: false, error: "Ed25519 signature verification failed" };
    }

    return { valid: true };
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown verification error";
    console.error("Signature verification failed:", error);
    return {
      valid: false,
      error: `Signature verification error: ${errorMessage}`,
    };
  }
}

/**
 * Verify a receipt signature using an external public key.
 * This allows verification against a node's registered public key.
 */
export async function verifyReceiptSignatureWithKey(
  receipt: MinimumViableReceipt,
  publicKeyHex: string
): Promise<VerificationResult> {
  try {
    // Extract signature and create unsigned receipt for verification
    const { signature, ...unsignedReceipt } = receipt;

    // Build the signable payload (matching Aegis CLI implementation)
    const signablePayload = getSignablePayload(unsignedReceipt);
    const message = new TextEncoder().encode(signablePayload);

    const signatureBytes = hexToBytes(signature);
    const publicKeyBytes = hexToBytes(publicKeyHex);

    // @noble/ed25519 v1.7.x: verify(signature, message, publicKey) returns Promise<boolean>
    const isValid = await verify(signatureBytes, message, publicKeyBytes);

    if (!isValid) {
      return { valid: false, error: "Ed25519 signature verification failed" };
    }

    return { valid: true };
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown verification error";
    console.error("Signature verification failed:", error);
    return {
      valid: false,
      error: `Signature verification error: ${errorMessage}`,
    };
  }
}

/**
 * Compute the hash of a receipt (used for transparency log).
 * This hashes the complete receipt including the signature.
 */
export function computeReceiptHash(receipt: MinimumViableReceipt): string {
  const canonicalJson = toCanonicalJson(receipt);
  return computeHash(canonicalJson);
}

/**
 * Validate hex string format.
 */
export function isValidHex(hex: string, expectedBytes: number): boolean {
  if (typeof hex !== "string") return false;
  if (hex.length !== expectedBytes * 2) return false;
  return /^[0-9a-fA-F]+$/.test(hex);
}

/**
 * Validate public key format (32 bytes = 64 hex chars).
 */
export function isValidPublicKey(publicKeyHex: string): boolean {
  return isValidHex(publicKeyHex, 32);
}

/**
 * Validate signature format (64 bytes = 128 hex chars).
 */
export function isValidSignature(signatureHex: string): boolean {
  return isValidHex(signatureHex, 64);
}

/**
 * Validate artifact hash format (32 bytes = 64 hex chars).
 */
export function isValidArtifactHash(hashHex: string): boolean {
  return isValidHex(hashHex, 32);
}
