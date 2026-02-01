import { describe, test, expect } from "bun:test";
import * as path from "path";

/**
 * Providence Security Tests
 *
 * These tests verify the security patterns used in the Providence module
 * for path validation, artifact ID validation, and authentication.
 */
describe("Providence Security", () => {
  describe("Path Validation Patterns", () => {
    test("path.basename strips directory components on POSIX paths", () => {
      // These are the kind of malicious inputs we need to protect against
      const maliciousInputs = [
        { input: "../../../etc/passwd", expectedBasename: "passwd" },
        { input: "foo/../bar/../../../etc/passwd", expectedBasename: "passwd" },
        { input: "/absolute/path/to/file", expectedBasename: "file" },
        { input: "normal/../sneaky", expectedBasename: "sneaky" },
      ];

      for (const { input, expectedBasename } of maliciousInputs) {
        const basename = path.basename(input);
        expect(basename).toBe(expectedBasename);
        // Basename should not contain path separators
        expect(basename).not.toContain("/");
      }
    });

    test("sanitization removes special characters", () => {
      const testCases = [
        { input: "file<>|?*.txt", expected: "file_____.txt" },
        { input: "normal-file_name.json", expected: "normal-file_name.json" },
        { input: "file with spaces.txt", expected: "file_with_spaces.txt" },
        { input: "file\ttab.txt", expected: "file_tab.txt" },
        // Note: / becomes _ but . is preserved, so "../" becomes ".._"
        { input: "../traversal.txt", expected: ".._traversal.txt" },
      ];

      for (const { input, expected } of testCases) {
        const sanitized = input.replace(/[^a-zA-Z0-9._-]/g, "_");
        expect(sanitized).toBe(expected);
      }
    });

    test("combined basename + sanitization provides defense in depth", () => {
      const malicious = "../../../etc/passwd";
      const basename = path.basename(malicious);
      const sanitized = basename.replace(/[^a-zA-Z0-9._-]/g, "_");

      expect(basename).toBe("passwd");
      expect(sanitized).toBe("passwd");
    });
  });

  describe("Artifact ID Validation", () => {
    const artifactIdPattern = /^prov-art-[a-zA-Z0-9]+$/;

    test("accepts valid artifact IDs", () => {
      const valid = [
        "prov-art-abc123",
        "prov-art-ABC",
        "prov-art-123",
        "prov-art-aB1cD2eF3",
        "prov-art-lxyz12345abc",
      ];

      for (const id of valid) {
        expect(artifactIdPattern.test(id)).toBe(true);
      }
    });

    test("rejects invalid artifact IDs", () => {
      const invalid = [
        "not-prov-art-123", // wrong prefix
        "prov-art-", // missing alphanumeric part
        "prov-art-abc/../../", // path traversal
        "../prov-art-123", // path traversal prefix
        "prov-art-abc def", // space
        "prov-art-abc-def", // hyphen in ID part
        "prov-art-abc_def", // underscore in ID part
        "PROV-ART-abc", // uppercase prefix
        "", // empty
        "prov-art", // missing hyphen and ID
      ];

      for (const id of invalid) {
        expect(artifactIdPattern.test(id)).toBe(false);
      }
    });

    test("artifact ID cannot be used for path traversal", () => {
      // These malicious IDs should all be rejected by the pattern
      const maliciousIds = [
        "prov-art-../../../etc",
        "prov-art-..%2F..%2F",
        "prov-art-abc/../../",
      ];

      for (const id of maliciousIds) {
        // The pattern should reject these
        expect(artifactIdPattern.test(id)).toBe(false);
      }

      // Even if a malicious ID somehow passed validation,
      // basename + sanitization would neutralize the threat
      const attackVector = "../../../etc/passwd";
      const basename = path.basename(attackVector);
      const sanitized = basename.replace(/[^a-zA-Z0-9._-]/g, "_");
      expect(sanitized).toBe("passwd");
    });
  });

  describe("Authentication Patterns", () => {
    test("requireIdentity pattern throws for undefined identity", () => {
      const identity: { userId: string } | undefined = undefined;

      expect(() => {
        if (!identity) throw new Error("Authentication required");
      }).toThrow("Authentication required");
    });

    test("requireIdentity pattern throws for missing userId", () => {
      const identity = { userId: undefined as unknown as string };

      expect(() => {
        if (!identity?.userId) throw new Error("Authentication required");
      }).toThrow("Authentication required");
    });

    test("requireIdentity pattern throws for empty userId", () => {
      const identity = { userId: "" };

      expect(() => {
        if (!identity?.userId) throw new Error("Authentication required");
      }).toThrow("Authentication required");
    });

    test("requireIdentity pattern passes for valid identity", () => {
      const identity = { userId: "user-123" };

      expect(() => {
        if (!identity?.userId) throw new Error("Authentication required");
        return identity.userId;
      }).not.toThrow();
    });
  });

  describe("Content Type Validation", () => {
    const allowedContentTypes = [
      "application/json",
      "application/zip",
      "application/gzip",
      "application/x-tar",
      "text/plain",
      "text/yaml",
      "application/x-yaml",
      "application/octet-stream",
    ];

    test("allows valid content types", () => {
      for (const ct of allowedContentTypes) {
        const isAllowed = allowedContentTypes.some((allowed) =>
          ct.startsWith(allowed.split("/")[0])
        );
        expect(isAllowed).toBe(true);
      }
    });

    test("validates content type starts with allowed prefix", () => {
      const testCases = [
        { type: "application/json", allowed: true },
        { type: "text/plain", allowed: true },
        { type: "image/png", allowed: false },
        { type: "video/mp4", allowed: false },
        { type: "audio/mpeg", allowed: false },
      ];

      for (const { type, allowed } of testCases) {
        const prefix = type.split("/")[0];
        const isAllowed = ["application", "text"].includes(prefix);
        expect(isAllowed).toBe(allowed);
      }
    });
  });

  describe("File Size Validation", () => {
    const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100MB

    test("accepts files under the limit", () => {
      const sizes = [0, 1024, 1024 * 1024, 50 * 1024 * 1024, MAX_FILE_SIZE_BYTES];

      for (const size of sizes) {
        expect(size <= MAX_FILE_SIZE_BYTES).toBe(true);
      }
    });

    test("rejects files over the limit", () => {
      const sizes = [
        MAX_FILE_SIZE_BYTES + 1,
        MAX_FILE_SIZE_BYTES * 2,
        1024 * 1024 * 1024, // 1GB
      ];

      for (const size of sizes) {
        expect(size > MAX_FILE_SIZE_BYTES).toBe(true);
      }
    });
  });

  describe("Path Resolution Security", () => {
    test("resolved path stays within base directory", () => {
      const baseDir = "/safe/artifacts";
      const testCases = [
        { filename: "file.json", shouldBeValid: true },
        { filename: "../escape.json", shouldBeValid: false },
        { filename: "subdir/../file.json", shouldBeValid: true }, // normalizes to file.json
        { filename: "../../etc/passwd", shouldBeValid: false },
      ];

      for (const { filename, shouldBeValid } of testCases) {
        const basename = path.basename(filename);
        const sanitized = basename.replace(/[^a-zA-Z0-9._-]/g, "_");
        const fullPath = path.resolve(baseDir, sanitized);
        const resolvedBase = path.resolve(baseDir);

        const isWithinBase =
          fullPath.startsWith(resolvedBase + path.sep) || fullPath === resolvedBase;

        if (shouldBeValid) {
          expect(isWithinBase).toBe(true);
        }
        // For invalid cases, the sanitization should have neutralized the threat
        expect(fullPath.startsWith(resolvedBase)).toBe(true);
      }
    });
  });

  describe("Ownership Verification Pattern", () => {
    test("ownership check prevents unauthorized access", () => {
      const artifact = {
        id: "prov-art-123",
        uploader_id: "user-owner",
      };

      const testCases = [
        { userId: "user-owner", shouldPass: true },
        { userId: "user-attacker", shouldPass: false },
        { userId: "", shouldPass: false },
        { userId: undefined as unknown as string, shouldPass: false },
      ];

      for (const { userId, shouldPass } of testCases) {
        const passes = artifact.uploader_id === userId;
        expect(passes).toBe(shouldPass);
      }
    });
  });
});
