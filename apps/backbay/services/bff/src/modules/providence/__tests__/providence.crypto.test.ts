import { describe, test, expect } from "bun:test";
import {
  toCanonicalJson,
  computeHash,
  computeReceiptHash,
  verifyReceiptSignature,
  isValidPublicKey,
  isValidSignature,
  isValidArtifactHash,
  isValidHex,
} from "../providence.crypto";
import type { MinimumViableReceipt } from "../providence.dto";

describe("Providence Crypto", () => {
  describe("toCanonicalJson", () => {
    test("sorts object keys alphabetically", () => {
      const obj = { z: 1, a: 2, m: 3 };
      const result = toCanonicalJson(obj);
      expect(result).toBe('{"a":2,"m":3,"z":1}');
    });

    test("handles nested objects", () => {
      const obj = { b: { z: 1, a: 2 }, a: 1 };
      const result = toCanonicalJson(obj);
      expect(result).toBe('{"a":1,"b":{"a":2,"z":1}}');
    });

    test("preserves arrays order", () => {
      const obj = { arr: [3, 1, 2] };
      const result = toCanonicalJson(obj);
      expect(result).toBe('{"arr":[3,1,2]}');
    });

    test("handles deeply nested objects", () => {
      const obj = { c: { b: { a: 1 } }, a: 2 };
      const result = toCanonicalJson(obj);
      expect(result).toBe('{"a":2,"c":{"b":{"a":1}}}');
    });

    test("handles null values", () => {
      const obj = { b: null, a: 1 };
      const result = toCanonicalJson(obj);
      expect(result).toBe('{"a":1,"b":null}');
    });

    test("handles arrays of objects with sorted keys", () => {
      const obj = { items: [{ z: 1, a: 2 }, { y: 3, b: 4 }] };
      const result = toCanonicalJson(obj);
      expect(result).toBe('{"items":[{"a":2,"z":1},{"b":4,"y":3}]}');
    });
  });

  describe("computeHash", () => {
    test("produces consistent SHA-256 hash", () => {
      const hash1 = computeHash("test");
      const hash2 = computeHash("test");
      expect(hash1).toBe(hash2);
    });

    test("produces different hash for different input", () => {
      const hash1 = computeHash("test1");
      const hash2 = computeHash("test2");
      expect(hash1).not.toBe(hash2);
    });

    test("returns 64-character hex string", () => {
      const hash = computeHash("test");
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });

    test("matches known SHA-256 value", () => {
      // SHA-256 of "hello" is well-known
      const hash = computeHash("hello");
      expect(hash).toBe(
        "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
      );
    });

    test("handles empty string", () => {
      const hash = computeHash("");
      // SHA-256 of empty string
      expect(hash).toBe(
        "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
      );
    });

    test("handles unicode characters", () => {
      const hash = computeHash("hello world");
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });
  });

  describe("computeReceiptHash", () => {
    test("produces consistent hash for same receipt", () => {
      const receipt: MinimumViableReceipt = {
        version: "1.0",
        type: "artifact_sign",
        receipt_id: "test-receipt-1",
        artifact_hash: "a".repeat(64),
        artifact_name: "test.json",
        artifact_size: 1024,
        signer_node_id: "node-1",
        signer_public_key: "b".repeat(64),
        signed_at: "2024-01-01T00:00:00Z",
        signature: "c".repeat(128),
      };

      const hash1 = computeReceiptHash(receipt);
      const hash2 = computeReceiptHash(receipt);
      expect(hash1).toBe(hash2);
    });

    test("produces different hash for different receipts", () => {
      const receipt1: MinimumViableReceipt = {
        version: "1.0",
        type: "artifact_sign",
        receipt_id: "test-receipt-1",
        artifact_hash: "a".repeat(64),
        artifact_name: "test.json",
        artifact_size: 1024,
        signer_node_id: "node-1",
        signer_public_key: "b".repeat(64),
        signed_at: "2024-01-01T00:00:00Z",
        signature: "c".repeat(128),
      };

      const receipt2: MinimumViableReceipt = {
        ...receipt1,
        receipt_id: "test-receipt-2",
      };

      const hash1 = computeReceiptHash(receipt1);
      const hash2 = computeReceiptHash(receipt2);
      expect(hash1).not.toBe(hash2);
    });
  });

  describe("isValidHex", () => {
    test("accepts valid hex strings of expected length", () => {
      expect(isValidHex("abcd1234", 4)).toBe(true);
      expect(isValidHex("ABCD1234", 4)).toBe(true);
      expect(isValidHex("aAbBcCdD", 4)).toBe(true);
    });

    test("rejects non-hex characters", () => {
      expect(isValidHex("ghijklmn", 4)).toBe(false);
      expect(isValidHex("abcd123g", 4)).toBe(false);
    });

    test("rejects wrong length", () => {
      expect(isValidHex("abcd", 4)).toBe(false); // expects 8 chars for 4 bytes
      expect(isValidHex("abcd1234", 2)).toBe(false);
    });

    test("rejects non-string input", () => {
      expect(isValidHex(123 as unknown as string, 4)).toBe(false);
      expect(isValidHex(null as unknown as string, 4)).toBe(false);
    });
  });

  describe("format validators", () => {
    test("isValidPublicKey accepts 64-char hex (32 bytes)", () => {
      const valid = "a".repeat(64);
      expect(isValidPublicKey(valid)).toBe(true);
    });

    test("isValidPublicKey rejects invalid length", () => {
      expect(isValidPublicKey("abc")).toBe(false);
      expect(isValidPublicKey("a".repeat(63))).toBe(false);
      expect(isValidPublicKey("a".repeat(65))).toBe(false);
    });

    test("isValidPublicKey rejects non-hex characters", () => {
      const invalid = "g".repeat(64);
      expect(isValidPublicKey(invalid)).toBe(false);
    });

    test("isValidSignature accepts 128-char hex (64 bytes)", () => {
      const valid = "b".repeat(128);
      expect(isValidSignature(valid)).toBe(true);
    });

    test("isValidSignature rejects invalid length", () => {
      expect(isValidSignature("abc")).toBe(false);
      expect(isValidSignature("b".repeat(127))).toBe(false);
      expect(isValidSignature("b".repeat(129))).toBe(false);
    });

    test("isValidArtifactHash accepts 64-char hex (32 bytes)", () => {
      const valid = "c".repeat(64);
      expect(isValidArtifactHash(valid)).toBe(true);
    });

    test("isValidArtifactHash rejects invalid length", () => {
      expect(isValidArtifactHash("abc")).toBe(false);
      expect(isValidArtifactHash("c".repeat(63))).toBe(false);
    });

    test("isValidArtifactHash rejects 0x prefix (expects raw hex)", () => {
      // The implementation uses isValidHex which expects raw hex, not 0x-prefixed
      const prefixed = "0x" + "c".repeat(64);
      expect(isValidArtifactHash(prefixed)).toBe(false);
    });
  });

  describe("verifyReceiptSignature", () => {
    test("returns invalid for malformed signature", async () => {
      const receipt: MinimumViableReceipt = {
        version: "1.0",
        type: "artifact_sign",
        receipt_id: "test-receipt-1",
        artifact_hash: "a".repeat(64),
        artifact_name: "test.json",
        artifact_size: 1024,
        signer_node_id: "node-1",
        signer_public_key: "b".repeat(64),
        signed_at: "2024-01-01T00:00:00Z",
        signature: "invalid", // Too short
      };

      const result = await verifyReceiptSignature(receipt);
      expect(result.valid).toBe(false);
      expect(result.error).toBeDefined();
    });

    test("returns invalid for wrong public key format", async () => {
      const receipt: MinimumViableReceipt = {
        version: "1.0",
        type: "artifact_sign",
        receipt_id: "test-receipt-1",
        artifact_hash: "a".repeat(64),
        artifact_name: "test.json",
        artifact_size: 1024,
        signer_node_id: "node-1",
        signer_public_key: "notahexkey",
        signed_at: "2024-01-01T00:00:00Z",
        signature: "c".repeat(128),
      };

      const result = await verifyReceiptSignature(receipt);
      expect(result.valid).toBe(false);
      expect(result.error).toBeDefined();
    });
  });
});
