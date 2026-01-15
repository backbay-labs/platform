/**
 * Core module tests.
 * Tests for errors, types, utility functions, and auth using Bun test runner.
 */
import { describe, expect, it, beforeEach, mock } from "bun:test";
import {
  ApiError,
  ConflictError,
  ForbiddenError,
  InternalError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
  formatError,
} from "../core/errors";
import { paginate, success } from "../core/types";
import { clearWalletSessionCache, type UserContext } from "../core/auth";

// ─────────────────────────────────────────────────────────────
// Error Classes Tests
// ─────────────────────────────────────────────────────────────

describe("Error Classes", () => {
  describe("ApiError", () => {
    it("should create base ApiError with all properties", () => {
      const error = new ApiError("TEST_CODE", 418, "Test message", {
        extra: "data",
      });

      expect(error.code).toBe("TEST_CODE");
      expect(error.statusCode).toBe(418);
      expect(error.message).toBe("Test message");
      expect(error.details).toEqual({ extra: "data" });
      expect(error.name).toBe("ApiError");
    });

    it("should be an instance of Error", () => {
      const error = new ApiError("TEST", 500, "Test");

      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(ApiError);
    });
  });

  describe("ValidationError", () => {
    it("should create validation error with correct status code", () => {
      const error = new ValidationError("Invalid input", {
        field: "email",
      });

      expect(error.code).toBe("VALIDATION_ERROR");
      expect(error.statusCode).toBe(400);
      expect(error.message).toBe("Invalid input");
      expect(error.details).toEqual({ field: "email" });
      expect(error.name).toBe("ValidationError");
    });

    it("should work without details", () => {
      const error = new ValidationError("Missing required field");

      expect(error.details).toBeUndefined();
    });
  });

  describe("UnauthorizedError", () => {
    it("should create with default message", () => {
      const error = new UnauthorizedError();

      expect(error.code).toBe("UNAUTHORIZED");
      expect(error.statusCode).toBe(401);
      expect(error.message).toBe("Authentication required");
      expect(error.name).toBe("UnauthorizedError");
    });

    it("should allow custom message", () => {
      const error = new UnauthorizedError("Token expired");

      expect(error.message).toBe("Token expired");
    });
  });

  describe("ForbiddenError", () => {
    it("should create with default message", () => {
      const error = new ForbiddenError();

      expect(error.code).toBe("FORBIDDEN");
      expect(error.statusCode).toBe(403);
      expect(error.message).toBe("Access denied");
      expect(error.name).toBe("ForbiddenError");
    });

    it("should allow custom message", () => {
      const error = new ForbiddenError("Insufficient permissions");

      expect(error.message).toBe("Insufficient permissions");
    });
  });

  describe("NotFoundError", () => {
    it("should create with resource and id", () => {
      const error = new NotFoundError("User", "user-123");

      expect(error.code).toBe("NOT_FOUND");
      expect(error.statusCode).toBe(404);
      expect(error.message).toBe("User with id 'user-123' not found");
      expect(error.name).toBe("NotFoundError");
    });

    it("should create with resource only", () => {
      const error = new NotFoundError("Session");

      expect(error.message).toBe("Session not found");
    });
  });

  describe("ConflictError", () => {
    it("should create with message", () => {
      const error = new ConflictError("Resource already exists");

      expect(error.code).toBe("CONFLICT");
      expect(error.statusCode).toBe(409);
      expect(error.message).toBe("Resource already exists");
      expect(error.name).toBe("ConflictError");
    });
  });

  describe("InternalError", () => {
    it("should create with default message", () => {
      const error = new InternalError();

      expect(error.code).toBe("INTERNAL_ERROR");
      expect(error.statusCode).toBe(500);
      expect(error.message).toBe("An unexpected error occurred");
      expect(error.name).toBe("InternalError");
    });

    it("should allow custom message", () => {
      const error = new InternalError("Database connection failed");

      expect(error.message).toBe("Database connection failed");
    });
  });

  describe("formatError", () => {
    it("should format ApiError correctly", () => {
      const error = new ValidationError("Invalid data", {
        fields: ["email"],
      });
      const formatted = formatError(error, "/api/test");

      expect(formatted.error.code).toBe("VALIDATION_ERROR");
      expect(formatted.error.message).toBe("Invalid data");
      expect(formatted.error.details).toEqual({ fields: ["email"] });
      expect(formatted.path).toBe("/api/test");
      expect(formatted.timestamp).toBeDefined();
    });

    it("should format unknown errors as internal errors", () => {
      const error = new Error("Unknown failure");
      const formatted = formatError(error, "/api/test");

      expect(formatted.error.code).toBe("INTERNAL_ERROR");
      expect(formatted.error.message).toBe("An unexpected error occurred");
      expect(formatted.path).toBe("/api/test");
    });

    it("should include ISO timestamp", () => {
      const error = new NotFoundError("User");
      const formatted = formatError(error);

      expect(formatted.timestamp).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/
      );
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Type Utilities Tests
// ─────────────────────────────────────────────────────────────

describe("Type Utilities", () => {
  describe("paginate", () => {
    it("should create paginated response with correct metadata", () => {
      const data = [{ id: 1 }, { id: 2 }, { id: 3 }];
      const result = paginate(data, 100, 1, 10);

      expect(result).toEqual({
        data: [{ id: 1 }, { id: 2 }, { id: 3 }],
        pagination: {
          total: 100,
          page: 1,
          pageSize: 10,
          totalPages: 10,
          hasNext: true,
          hasPrev: false,
        },
      });
    });

    it("should calculate totalPages correctly", () => {
      const result = paginate([], 25, 1, 10);

      expect(result.pagination.totalPages).toBe(3); // 25/10 = 2.5 → 3 pages
    });

    it("should set hasNext correctly on last page", () => {
      const result = paginate([], 30, 3, 10);

      expect(result.pagination.hasNext).toBe(false);
      expect(result.pagination.hasPrev).toBe(true);
    });

    it("should set hasPrev correctly on first page", () => {
      const result = paginate([], 30, 1, 10);

      expect(result.pagination.hasPrev).toBe(false);
    });

    it("should handle single page", () => {
      const result = paginate([{ id: 1 }], 5, 1, 10);

      expect(result.pagination.totalPages).toBe(1);
      expect(result.pagination.hasNext).toBe(false);
      expect(result.pagination.hasPrev).toBe(false);
    });

    it("should handle empty result set", () => {
      const result = paginate([], 0, 1, 10);

      expect(result.pagination.total).toBe(0);
      expect(result.pagination.totalPages).toBe(0);
      expect(result.pagination.hasNext).toBe(false);
      expect(result.pagination.hasPrev).toBe(false);
    });

    it("should handle middle page", () => {
      const result = paginate([], 50, 3, 10);

      expect(result.pagination.hasNext).toBe(true);
      expect(result.pagination.hasPrev).toBe(true);
    });
  });

  describe("success", () => {
    it("should wrap data in success envelope", () => {
      const data = { id: "123", name: "Test" };
      const result = success(data);

      expect(result).toEqual({
        data: { id: "123", name: "Test" },
      });
    });

    it("should handle array data", () => {
      const data = [1, 2, 3];
      const result = success(data);

      expect(result).toEqual({ data: [1, 2, 3] });
    });

    it("should handle null data", () => {
      const result = success(null);

      expect(result).toEqual({ data: null });
    });

    it("should preserve complex nested objects", () => {
      const data = {
        user: {
          id: "1",
          profile: { name: "Test", tags: ["a", "b"] },
        },
      };
      const result = success(data);

      expect(result.data).toEqual(data);
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Environment Configuration Tests
// ─────────────────────────────────────────────────────────────

describe("Environment Configuration", () => {
  it("should export env object", async () => {
    const { env } = await import("../lib/env");

    expect(env).toBeDefined();
    expect(env.PORT).toBeDefined();
  });

  it("should have default PORT value", async () => {
    const { env } = await import("../lib/env");

    expect(typeof env.PORT).toBe("number");
  });
});

// ─────────────────────────────────────────────────────────────
// Date/Time Utility Tests
// ─────────────────────────────────────────────────────────────

describe("Date Utilities", () => {
  describe("Date Range Handling", () => {
    it("should correctly identify dates within range", () => {
      const from = new Date("2024-01-01");
      const to = new Date("2024-12-31");
      const testDate = new Date("2024-06-15");

      expect(testDate >= from && testDate <= to).toBe(true);
    });

    it("should correctly identify dates outside range", () => {
      const from = new Date("2024-01-01");
      const to = new Date("2024-12-31");
      const testDate = new Date("2023-06-15");

      expect(testDate >= from && testDate <= to).toBe(false);
    });
  });

  describe("ISO String Handling", () => {
    it("should parse ISO strings correctly", () => {
      const isoString = "2024-06-15T10:30:00.000Z";
      const date = new Date(isoString);

      expect(date.toISOString()).toBe(isoString);
    });

    it("should handle timezone correctly", () => {
      const date = new Date("2024-06-15T10:30:00.000Z");

      expect(date.getUTCHours()).toBe(10);
      expect(date.getUTCMinutes()).toBe(30);
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Type Guards Tests
// ─────────────────────────────────────────────────────────────

describe("Type Guards", () => {
  describe("isValidPaginationParams", () => {
    const isValidPaginationParams = (params: unknown): boolean => {
      if (typeof params !== "object" || params === null) return false;
      const p = params as { page?: number; pageSize?: number };
      if (p.page !== undefined && (typeof p.page !== "number" || p.page < 1))
        return false;
      if (
        p.pageSize !== undefined &&
        (typeof p.pageSize !== "number" || p.pageSize < 1 || p.pageSize > 100)
      )
        return false;
      return true;
    };

    it("should validate valid pagination params", () => {
      expect(isValidPaginationParams({ page: 1, pageSize: 20 })).toBe(true);
      expect(isValidPaginationParams({ page: 5 })).toBe(true);
      expect(isValidPaginationParams({ pageSize: 50 })).toBe(true);
      expect(isValidPaginationParams({})).toBe(true);
    });

    it("should reject invalid pagination params", () => {
      expect(isValidPaginationParams({ page: 0 })).toBe(false);
      expect(isValidPaginationParams({ page: -1 })).toBe(false);
      expect(isValidPaginationParams({ pageSize: 0 })).toBe(false);
      expect(isValidPaginationParams({ pageSize: 101 })).toBe(false);
      expect(isValidPaginationParams(null)).toBe(false);
      expect(isValidPaginationParams("string")).toBe(false);
    });
  });

  describe("isValidUUID", () => {
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const isValidUUID = (value: string): boolean => uuidRegex.test(value);

    it("should validate valid UUIDs", () => {
      expect(isValidUUID("123e4567-e89b-12d3-a456-426614174000")).toBe(true);
      expect(isValidUUID("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
    });

    it("should reject invalid UUIDs", () => {
      expect(isValidUUID("not-a-uuid")).toBe(false);
      expect(isValidUUID("123")).toBe(false);
      expect(isValidUUID("")).toBe(false);
      expect(isValidUUID("123e4567-e89b-12d3-a456")).toBe(false); // Too short
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Filter Operator Tests
// ─────────────────────────────────────────────────────────────

describe("Filter Operators", () => {
  describe("String Filters", () => {
    const applyStringFilter = (
      value: string,
      filter: string,
      operator: string
    ): boolean => {
      switch (operator) {
        case "eq":
          return value === filter;
        case "neq":
          return value !== filter;
        case "contains":
          return value.toLowerCase().includes(filter.toLowerCase());
        case "startsWith":
          return value.toLowerCase().startsWith(filter.toLowerCase());
        default:
          return false;
      }
    };

    it("should handle eq operator", () => {
      expect(applyStringFilter("hello", "hello", "eq")).toBe(true);
      expect(applyStringFilter("hello", "world", "eq")).toBe(false);
    });

    it("should handle neq operator", () => {
      expect(applyStringFilter("hello", "world", "neq")).toBe(true);
      expect(applyStringFilter("hello", "hello", "neq")).toBe(false);
    });

    it("should handle contains operator", () => {
      expect(applyStringFilter("hello world", "wor", "contains")).toBe(true);
      expect(applyStringFilter("hello", "xyz", "contains")).toBe(false);
    });

    it("should handle startsWith operator", () => {
      expect(applyStringFilter("hello world", "hello", "startsWith")).toBe(
        true
      );
      expect(applyStringFilter("hello world", "world", "startsWith")).toBe(
        false
      );
    });
  });

  describe("Numeric Filters", () => {
    const applyNumericFilter = (
      value: number,
      filter: number,
      operator: string
    ): boolean => {
      switch (operator) {
        case "eq":
          return value === filter;
        case "neq":
          return value !== filter;
        case "gt":
          return value > filter;
        case "gte":
          return value >= filter;
        case "lt":
          return value < filter;
        case "lte":
          return value <= filter;
        default:
          return false;
      }
    };

    it("should handle gt operator", () => {
      expect(applyNumericFilter(10, 5, "gt")).toBe(true);
      expect(applyNumericFilter(5, 10, "gt")).toBe(false);
    });

    it("should handle gte operator", () => {
      expect(applyNumericFilter(10, 10, "gte")).toBe(true);
      expect(applyNumericFilter(10, 5, "gte")).toBe(true);
      expect(applyNumericFilter(5, 10, "gte")).toBe(false);
    });

    it("should handle lt operator", () => {
      expect(applyNumericFilter(5, 10, "lt")).toBe(true);
      expect(applyNumericFilter(10, 5, "lt")).toBe(false);
    });

    it("should handle lte operator", () => {
      expect(applyNumericFilter(10, 10, "lte")).toBe(true);
      expect(applyNumericFilter(5, 10, "lte")).toBe(true);
      expect(applyNumericFilter(10, 5, "lte")).toBe(false);
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Wallet Auth Tests
// ─────────────────────────────────────────────────────────────

describe("Wallet Auth", () => {
  beforeEach(() => {
    // Clear cache before each test
    clearWalletSessionCache();
  });

  describe("Wallet Token Format", () => {
    it("should parse valid wallet token format", () => {
      const token = "wallet:0x1234567890abcdef:session-id-123";
      const parts = token.split(":");

      expect(parts.length).toBe(3);
      expect(parts[0]).toBe("wallet");
      expect(parts[1]).toBe("0x1234567890abcdef");
      expect(parts[2]).toBe("session-id-123");
    });

    it("should identify wallet tokens by prefix", () => {
      const walletToken = "wallet:0xabc:sess123";
      const jwtToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...";

      expect(walletToken.startsWith("wallet:")).toBe(true);
      expect(jwtToken.startsWith("wallet:")).toBe(false);
    });

    it("should reject invalid wallet token formats", () => {
      const invalidTokens = [
        { token: "wallet:", reason: "missing parts" },
        { token: "wallet:address", reason: "only 2 parts" },
        { token: "bearer:0xabc:sess", reason: "wrong prefix" },
        { token: "", reason: "empty" },
        { token: "wallet::", reason: "empty address" },
        { token: "wallet:addr:", reason: "empty session" },
      ];

      for (const { token, reason } of invalidTokens) {
        const parts = token.split(":");
        const isValid =
          parts.length === 3 &&
          parts[0] === "wallet" &&
          parts[1].length > 0 &&
          parts[2].length > 0;
        expect(isValid).toBe(false);
      }
    });
  });

  describe("UserContext for Wallet Auth", () => {
    it("should create user context with wallet fields", () => {
      const walletAddress = "0x1234567890abcdef1234567890abcdef12345678";
      const sessionId = "session-uuid-123";

      const user: UserContext = {
        id: `wallet:${walletAddress.toLowerCase()}`,
        role: "authenticated",
        appMetadata: {},
        userMetadata: {},
        sessionId,
        authMethod: "wallet",
        walletAddress,
      };

      expect(user.authMethod).toBe("wallet");
      expect(user.walletAddress).toBe(walletAddress);
      expect(user.id).toStartWith("wallet:");
      expect(user.role).toBe("authenticated");
    });

    it("should differentiate between JWT and wallet auth methods", () => {
      const jwtUser: UserContext = {
        id: "user-uuid",
        email: "user@example.com",
        role: "authenticated",
        appMetadata: {},
        userMetadata: {},
        authMethod: "jwt",
      };

      const walletUser: UserContext = {
        id: "wallet:0xabc",
        role: "authenticated",
        appMetadata: {},
        userMetadata: {},
        authMethod: "wallet",
        walletAddress: "0xabc",
      };

      expect(jwtUser.authMethod).toBe("jwt");
      expect(walletUser.authMethod).toBe("wallet");
      expect(jwtUser.email).toBeDefined();
      expect(walletUser.walletAddress).toBeDefined();
    });
  });

  describe("Address Normalization", () => {
    it("should normalize wallet addresses to lowercase", () => {
      const addresses = [
        "0xABCDEF1234567890ABCDEF1234567890ABCDEF12",
        "0xabcdef1234567890abcdef1234567890abcdef12",
        "0xAbCdEf1234567890AbCdEf1234567890AbCdEf12",
      ];

      const normalized = addresses.map((a) => a.toLowerCase());

      expect(normalized[0]).toBe(normalized[1]);
      expect(normalized[1]).toBe(normalized[2]);
    });

    it("should compare addresses case-insensitively", () => {
      const claimed = "0xABCDEF1234567890ABCDEF1234567890ABCDEF12";
      const verified = "0xabcdef1234567890abcdef1234567890abcdef12";

      expect(claimed.toLowerCase()).toBe(verified.toLowerCase());
    });
  });

  describe("Cache Management", () => {
    it("should clear session cache", () => {
      // Just verify the function exists and runs without error
      expect(() => clearWalletSessionCache()).not.toThrow();
    });
  });
});
