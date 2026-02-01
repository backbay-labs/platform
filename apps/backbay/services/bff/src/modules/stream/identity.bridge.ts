// apps/backbay/services/bff/src/modules/stream/identity.bridge.ts

import * as secp256k1 from "@noble/secp256k1";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils";
import { base58btc } from "multiformats/bases/base58";
import type { StreamIdentity } from "./stream.dto";

// In production, these would be stored encrypted in a vault (e.g., AWS KMS, Vault)
// For now, we use an in-memory map for development
const identityStore = new Map<string, {
  identity: StreamIdentity;
  privateKeyHex: string; // In production: encrypted blob or KMS key reference
}>();

const PDS_URL = process.env.BACKBAY_PDS_URL || "https://stream.backbay.io";
const DID_PREFIX = "did:web:stream.backbay.io:u:";

/**
 * Generate a new secp256k1 keypair
 */
function generateKeypair(): { privateKey: Uint8Array; publicKey: Uint8Array } {
  const privateKey = secp256k1.utils.randomSecretKey();
  const publicKey = secp256k1.getPublicKey(privateKey);
  return { privateKey, publicKey };
}

/**
 * Encode public key as multibase (base58btc with prefix)
 */
function encodePublicKeyMultibase(publicKey: Uint8Array): string {
  // secp256k1 multicodec prefix: 0xe7 0x01
  const prefixed = new Uint8Array([0xe7, 0x01, ...publicKey]);
  return base58btc.encode(prefixed);
}

/**
 * Generate DID and handle from user ID
 */
function generateDidAndHandle(userId: string): { did: string; handle: string } {
  // Sanitize userId for handle (alphanumeric + hyphens only)
  const sanitized = userId.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 32);
  return {
    did: `${DID_PREFIX}${userId}`,
    handle: `${sanitized}.stream.backbay.io`,
  };
}

export const identityBridge = {
  /**
   * Get or create stream identity for a Backbay user
   */
  async getOrCreateIdentity(backbayUserId: string): Promise<{
    identity: StreamIdentity;
    created: boolean;
  }> {
    // Check if identity already exists
    const existing = identityStore.get(backbayUserId);
    if (existing) {
      return { identity: existing.identity, created: false };
    }

    // Generate new keypair
    const { privateKey, publicKey } = generateKeypair();
    const { did, handle } = generateDidAndHandle(backbayUserId);

    const identity: StreamIdentity = {
      backbay_user_id: backbayUserId,
      did,
      handle,
      stream_key_id: `sk_${backbayUserId}_${Date.now()}`,
      stream_key_created_at: new Date().toISOString(),
      pds_url: PDS_URL,
      public_key_multibase: encodePublicKeyMultibase(publicKey),
    };

    // Store identity with encrypted private key
    // TODO: In production, encrypt with KMS or store in Vault
    identityStore.set(backbayUserId, {
      identity,
      privateKeyHex: bytesToHex(privateKey),
    });

    // TODO: Publish place.stream.key record to ATProto PDS
    // await publishStreamKeyRecord(did, publicKey);

    return { identity, created: true };
  },

  /**
   * Get existing identity (returns null if not found)
   */
  async getIdentity(backbayUserId: string): Promise<StreamIdentity | null> {
    const stored = identityStore.get(backbayUserId);
    return stored?.identity ?? null;
  },

  /**
   * Get decrypted stream key for ingest
   * Returns the key in a format suitable for RTMP stream key
   */
  async getStreamKey(backbayUserId: string): Promise<string | null> {
    const stored = identityStore.get(backbayUserId);
    if (!stored) return null;

    // Format: <privateKeyHex>@<did>
    // This format allows Streamplace to verify the key against the published record
    return `${stored.privateKeyHex}@${stored.identity.did}`;
  },

  /**
   * Rotate stream key (generate new keypair)
   */
  async rotateKey(backbayUserId: string): Promise<StreamIdentity | null> {
    const stored = identityStore.get(backbayUserId);
    if (!stored) return null;

    // Generate new keypair
    const { privateKey, publicKey } = generateKeypair();

    // Update identity
    const updatedIdentity: StreamIdentity = {
      ...stored.identity,
      stream_key_id: `sk_${backbayUserId}_${Date.now()}`,
      stream_key_rotated_at: new Date().toISOString(),
      public_key_multibase: encodePublicKeyMultibase(publicKey),
    };

    identityStore.set(backbayUserId, {
      identity: updatedIdentity,
      privateKeyHex: bytesToHex(privateKey),
    });

    // TODO: Update place.stream.key record on PDS

    return updatedIdentity;
  },

  /**
   * Revoke stream identity (delete key, remove from PDS)
   */
  async revokeIdentity(backbayUserId: string): Promise<boolean> {
    const existed = identityStore.has(backbayUserId);
    identityStore.delete(backbayUserId);

    // TODO: Delete place.stream.key record from PDS

    return existed;
  },

  /**
   * Sign data with user's stream key (for segment signing, etc.)
   */
  async signData(backbayUserId: string, data: Uint8Array): Promise<string | null> {
    const stored = identityStore.get(backbayUserId);
    if (!stored) return null;

    const privateKey = hexToBytes(stored.privateKeyHex);
    const hash = sha256(data);
    // signAsync returns raw bytes (compact 64-byte format) in v3 API
    const signatureBytes = await secp256k1.signAsync(hash, privateKey);

    return bytesToHex(signatureBytes);
  },

  /**
   * Verify a signature against a user's public key
   */
  async verifySignature(
    backbayUserId: string,
    data: Uint8Array,
    signatureHex: string
  ): Promise<boolean> {
    const stored = identityStore.get(backbayUserId);
    if (!stored) return false;

    try {
      const publicKeyMultibase = stored.identity.public_key_multibase;
      const decoded = base58btc.decode(publicKeyMultibase);
      // Skip multicodec prefix (2 bytes)
      const publicKey = decoded.slice(2);

      const hash = sha256(data);
      // v3 API: Signature.fromBytes for compact 64-byte format
      const signatureBytes = hexToBytes(signatureHex);

      return secp256k1.verify(signatureBytes, hash, publicKey);
    } catch {
      return false;
    }
  },
};
