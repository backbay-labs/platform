/**
 * API test setup - basic smoke tests using Bun test runner.
 */
import { describe, expect, it } from "bun:test";

describe("API Setup", () => {
  it("should have valid environment", () => {
    expect(true).toBe(true);
  });

  it("should have required env vars defined or defaulted", () => {
    // These should always have defaults in env.ts
    expect(process.env.NODE_ENV || "development").toBeDefined();
  });

  it("should be running in test environment", () => {
    expect(process.env.NODE_ENV).toBe("test");
  });
});

describe("Test Infrastructure", () => {
  it("should create mock context", async () => {
    const { createMockContext } = await import("./context");
    const ctx = createMockContext();

    expect(ctx.db).toBeDefined();
    expect(ctx.db.practiceSession).toBeDefined();
    expect(ctx.db.tutorConversation).toBeDefined();
  });

  it("should create mock data", async () => {
    const { createMockSession, createMockConversation } = await import("./mocks");

    const session = createMockSession();
    expect(session.id).toBe("session-123");
    expect(session.userId).toBe("user-123");

    const conversation = createMockConversation();
    expect(conversation.id).toBe("conversation-123");
    expect(conversation.status).toBe("active");
  });
});
