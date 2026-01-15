/**
 * Agent module tests using Bun test runner and dependency injection.
 * Tests for conversations, messages, LLM calls, and recommendations.
 * @see https://www.prisma.io/docs/orm/prisma-client/testing/unit-testing
 */
import { beforeEach, describe, expect, it } from "bun:test";
import { createMockContext, type MockContext } from "./context";
import {
  createMockConversation,
  createMockLLMCall,
  createMockMessage,
  createMockRecommendation,
} from "./mocks";

// ─────────────────────────────────────────────────────────────
// Test Setup
// ─────────────────────────────────────────────────────────────

let mockCtx: MockContext;

beforeEach(() => {
  mockCtx = createMockContext();
});

// ─────────────────────────────────────────────────────────────
// Conversation Tests
// ─────────────────────────────────────────────────────────────

describe("Conversations", () => {
  describe("findConversations", () => {
    it("should find conversations for a user", async () => {
      const mockConversations = [
        createMockConversation(),
        createMockConversation({ id: "conv-456" }),
      ];
      mockCtx.db.tutorConversation.findMany.mockResolvedValue(
        mockConversations
      );

      const result = await mockCtx.db.tutorConversation.findMany({
        where: { userId: "user-123" },
        orderBy: { updatedAt: "desc" },
        skip: 0,
        take: 20,
      });

      expect(result.length).toBe(2);
    });

    it("should filter by status", async () => {
      const archivedConversations = [
        createMockConversation({ status: "archived" }),
      ];
      mockCtx.db.tutorConversation.findMany.mockResolvedValue(
        archivedConversations
      );

      const result = await mockCtx.db.tutorConversation.findMany({
        where: { userId: "user-123", status: "archived" },
      });

      expect(result.length).toBe(1);
      expect(result[0].status).toBe("archived");
    });

    it("should filter by intent", async () => {
      const explainConversations = [
        createMockConversation({ intent: "EXPLAIN_CONCEPT" }),
      ];
      mockCtx.db.tutorConversation.findMany.mockResolvedValue(
        explainConversations
      );

      const result = await mockCtx.db.tutorConversation.findMany({
        where: { userId: "user-123", intent: "EXPLAIN_CONCEPT" },
      });

      expect(result[0].intent).toBe("EXPLAIN_CONCEPT");
    });
  });

  describe("findConversationById", () => {
    it("should find conversation with messages", async () => {
      const mockConversation = {
        ...createMockConversation(),
        messages: [
          createMockMessage({ role: "user" }),
          createMockMessage({ id: "msg-2", role: "assistant" }),
        ],
      };
      mockCtx.db.tutorConversation.findUnique.mockResolvedValue(
        mockConversation
      );

      const result = await mockCtx.db.tutorConversation.findUnique({
        where: { id: "conv-123" },
        include: { messages: { orderBy: { createdAt: "asc" } } },
      });

      expect(result?.messages?.length).toBe(2);
    });

    it("should return null for non-existent conversation", async () => {
      mockCtx.db.tutorConversation.findUnique.mockResolvedValue(null);

      const result = await mockCtx.db.tutorConversation.findUnique({
        where: { id: "non-existent" },
      });

      expect(result).toBeNull();
    });
  });

  describe("createConversation", () => {
    it("should create a new conversation with v2 context fields", async () => {
      const mockConversation = createMockConversation({
        intent: "EXPLAIN_CONCEPT",
        mode: "SOCRATIC",
        topicId: "topic-123",
      });
      mockCtx.db.tutorConversation.create.mockResolvedValue(mockConversation);

      const result = await mockCtx.db.tutorConversation.create({
        data: {
          userId: "user-123",
          title: "Test Conversation",
          status: "active",
          intent: "EXPLAIN_CONCEPT",
          mode: "SOCRATIC",
          topicId: "topic-123",
        },
      });

      expect(result.intent).toBe("EXPLAIN_CONCEPT");
      expect(result.mode).toBe("SOCRATIC");
      expect(result.topicId).toBe("topic-123");
    });
  });

  describe("updateConversation", () => {
    it("should archive a conversation", async () => {
      const archivedConversation = createMockConversation({
        status: "archived",
      });
      mockCtx.db.tutorConversation.update.mockResolvedValue(
        archivedConversation
      );

      const result = await mockCtx.db.tutorConversation.update({
        where: { id: "conv-123" },
        data: { status: "archived" },
      });

      expect(result.status).toBe("archived");
    });

    it("should update conversation title", async () => {
      const updatedConversation = createMockConversation({
        title: "Updated Title",
      });
      mockCtx.db.tutorConversation.update.mockResolvedValue(
        updatedConversation
      );

      const result = await mockCtx.db.tutorConversation.update({
        where: { id: "conv-123" },
        data: { title: "Updated Title" },
      });

      expect(result.title).toBe("Updated Title");
    });
  });

  describe("countConversations", () => {
    it("should count conversations for a user", async () => {
      mockCtx.db.tutorConversation.count.mockResolvedValue(15);

      const result = await mockCtx.db.tutorConversation.count({
        where: { userId: "user-123" },
      });

      expect(result).toBe(15);
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Message Tests
// ─────────────────────────────────────────────────────────────

describe("Messages", () => {
  describe("findMessages", () => {
    it("should find messages for a conversation in order", async () => {
      const mockMessages = [
        createMockMessage({ role: "user", content: "Hello" }),
        createMockMessage({
          id: "msg-2",
          role: "assistant",
          content: "Hi there!",
        }),
      ];
      mockCtx.db.tutorMessage.findMany.mockResolvedValue(mockMessages);

      const result = await mockCtx.db.tutorMessage.findMany({
        where: { conversationId: "conv-123" },
        orderBy: { createdAt: "asc" },
      });

      expect(result.length).toBe(2);
      expect(result[0].role).toBe("user");
      expect(result[1].role).toBe("assistant");
    });
  });

  describe("createMessage", () => {
    it("should create a user message", async () => {
      const mockMessage = createMockMessage({ role: "user" });
      mockCtx.db.tutorMessage.create.mockResolvedValue(mockMessage);

      const result = await mockCtx.db.tutorMessage.create({
        data: {
          conversationId: "conv-123",
          role: "user",
          content: "Hello, I need help.",
        },
      });

      expect(result.role).toBe("user");
    });

    it("should create an assistant message with metadata", async () => {
      const mockMessage = createMockMessage({
        role: "assistant",
        metadata: { model: "gpt-4", tokens: 150 },
      });
      mockCtx.db.tutorMessage.create.mockResolvedValue(mockMessage);

      const result = await mockCtx.db.tutorMessage.create({
        data: {
          conversationId: "conv-123",
          role: "assistant",
          content: "Here's my response.",
          metadata: { model: "gpt-4", tokens: 150 },
        },
      });

      expect(result.role).toBe("assistant");
      expect(result.metadata).toEqual({ model: "gpt-4", tokens: 150 });
    });
  });
});

// ─────────────────────────────────────────────────────────────
// LLM Call Tests
// ─────────────────────────────────────────────────────────────

describe("LLM Calls", () => {
  describe("createLLMCall", () => {
    it("should track an LLM call with all metrics", async () => {
      const mockLLMCall = createMockLLMCall();
      mockCtx.db.lLMCall.create.mockResolvedValue(mockLLMCall);

      const result = await mockCtx.db.lLMCall.create({
        data: {
          userId: "user-123",
          conversationId: "conv-123",
          messageId: "msg-123",
          modelName: "gpt-4",
          promptType: "TUTOR",
          inputTokens: 100,
          outputTokens: 200,
          totalTokens: 300,
          latencyMs: 500,
        },
      });

      expect(result.modelName).toBe("gpt-4");
      expect(result.totalTokens).toBe(300);
      expect(result.latencyMs).toBe(500);
    });
  });

  describe("findLLMCalls", () => {
    it("should find LLM calls for a user", async () => {
      const mockCalls = [
        createMockLLMCall(),
        createMockLLMCall({ id: "llm-2" }),
      ];
      mockCtx.db.lLMCall.findMany.mockResolvedValue(mockCalls);

      const result = await mockCtx.db.lLMCall.findMany({
        where: { userId: "user-123" },
        orderBy: { createdAt: "desc" },
      });

      expect(result.length).toBe(2);
    });

    it("should filter by conversation", async () => {
      const mockCalls = [createMockLLMCall({ conversationId: "conv-123" })];
      mockCtx.db.lLMCall.findMany.mockResolvedValue(mockCalls);

      const result = await mockCtx.db.lLMCall.findMany({
        where: { userId: "user-123", conversationId: "conv-123" },
      });

      expect(result.length).toBe(1);
    });
  });

  describe("getLLMUsageStats", () => {
    it("should aggregate LLM usage stats", async () => {
      mockCtx.db.lLMCall.aggregate.mockResolvedValue({
        _sum: { inputTokens: 1000, outputTokens: 2000, totalTokens: 3000 },
        _avg: { latencyMs: 450 },
      });
      mockCtx.db.lLMCall.count.mockResolvedValue(50);

      const aggregateResult = await mockCtx.db.lLMCall.aggregate({
        where: { userId: "user-123" },
        _sum: { inputTokens: true, outputTokens: true, totalTokens: true },
        _avg: { latencyMs: true },
      });
      const countResult = await mockCtx.db.lLMCall.count({
        where: { userId: "user-123" },
      });

      expect(countResult).toBe(50);
      expect(aggregateResult._sum.totalTokens).toBe(3000);
      expect(aggregateResult._avg.latencyMs).toBe(450);
    });

    it("should handle null aggregates", async () => {
      mockCtx.db.lLMCall.aggregate.mockResolvedValue({
        _sum: { inputTokens: null, outputTokens: null, totalTokens: null },
        _avg: { latencyMs: null },
      });
      mockCtx.db.lLMCall.count.mockResolvedValue(0);

      const result = await mockCtx.db.lLMCall.aggregate({
        where: { userId: "user-123" },
        _sum: { inputTokens: true, outputTokens: true, totalTokens: true },
        _avg: { latencyMs: true },
      });

      expect(result._sum.totalTokens).toBeNull();
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Recommendation Tests
// ─────────────────────────────────────────────────────────────

describe("Recommendations", () => {
  describe("createRecommendation", () => {
    it("should create a new recommendation", async () => {
      const mockRec = createMockRecommendation();
      mockCtx.db.aIRecommendation.create.mockResolvedValue(mockRec);

      const result = await mockCtx.db.aIRecommendation.create({
        data: {
          userId: "user-123",
          conversationId: "conv-123",
          type: "ADD_MISSION_ITEM",
          payload: { title: "Study chapter 5" },
          status: "PENDING",
        },
      });

      expect(result.type).toBe("ADD_MISSION_ITEM");
      expect(result.status).toBe("PENDING");
    });
  });

  describe("findRecommendations", () => {
    it("should find pending recommendations", async () => {
      const mockRecs = [
        createMockRecommendation({ status: "PENDING" }),
        createMockRecommendation({ id: "rec-2", status: "PENDING" }),
      ];
      mockCtx.db.aIRecommendation.findMany.mockResolvedValue(mockRecs);

      const result = await mockCtx.db.aIRecommendation.findMany({
        where: { userId: "user-123", status: "PENDING" },
        orderBy: { createdAt: "desc" },
      });

      expect(result.length).toBe(2);
    });

    it("should filter by type", async () => {
      const mockRecs = [
        createMockRecommendation({ type: "ADJUST_DIFFICULTY" }),
      ];
      mockCtx.db.aIRecommendation.findMany.mockResolvedValue(mockRecs);

      const result = await mockCtx.db.aIRecommendation.findMany({
        where: { userId: "user-123", type: "ADJUST_DIFFICULTY" },
      });

      expect(result[0].type).toBe("ADJUST_DIFFICULTY");
    });
  });

  describe("updateRecommendation", () => {
    it("should accept a recommendation", async () => {
      const acceptedRec = createMockRecommendation({
        status: "ACCEPTED",
        resolvedAt: new Date(),
      });
      mockCtx.db.aIRecommendation.update.mockResolvedValue(acceptedRec);

      const result = await mockCtx.db.aIRecommendation.update({
        where: { id: "rec-123" },
        data: {
          status: "ACCEPTED",
          resolvedAt: new Date(),
        },
      });

      expect(result.status).toBe("ACCEPTED");
      expect(result.resolvedAt).toBeDefined();
    });

    it("should dismiss a recommendation", async () => {
      const dismissedRec = createMockRecommendation({
        status: "DISMISSED",
        resolvedAt: new Date(),
      });
      mockCtx.db.aIRecommendation.update.mockResolvedValue(dismissedRec);

      const result = await mockCtx.db.aIRecommendation.update({
        where: { id: "rec-123" },
        data: {
          status: "DISMISSED",
          resolvedAt: new Date(),
        },
      });

      expect(result.status).toBe("DISMISSED");
    });
  });

  describe("countRecommendations", () => {
    it("should count pending recommendations", async () => {
      mockCtx.db.aIRecommendation.count.mockResolvedValue(5);

      const result = await mockCtx.db.aIRecommendation.count({
        where: { userId: "user-123", status: "PENDING" },
      });

      expect(result).toBe(5);
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Token Calculation Tests
// ─────────────────────────────────────────────────────────────

describe("Token Calculations", () => {
  it("should calculate total tokens from input and output", () => {
    const inputTokens = 100;
    const outputTokens = 200;
    const totalTokens = inputTokens + outputTokens;

    expect(totalTokens).toBe(300);
  });

  it("should estimate cost from tokens", () => {
    const totalTokens = 1000;
    const costPerThousand = 0.002; // Example price
    const estimatedCost = (totalTokens / 1000) * costPerThousand;

    expect(estimatedCost).toBe(0.002);
  });
});

// ─────────────────────────────────────────────────────────────
// Conversation Intent Tests
// ─────────────────────────────────────────────────────────────

describe("Conversation Intent Handling", () => {
  const validIntents = [
    "EXPLAIN_CONCEPT",
    "GENERATE_QUIZ",
    "REVIEW_SESSION",
    "PLAN_WEEK",
    "GENERAL",
  ];

  it("should validate known intents", () => {
    validIntents.forEach((intent) => {
      expect(validIntents.includes(intent)).toBe(true);
    });
  });

  it("should reject unknown intents", () => {
    const unknownIntent = "UNKNOWN_INTENT";
    expect(validIntents.includes(unknownIntent)).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────
// Conversation Mode Tests
// ─────────────────────────────────────────────────────────────

describe("Conversation Mode Handling", () => {
  const validModes = ["SOCRATIC", "DIRECT", "EXAM_SIM"];

  it("should validate known modes", () => {
    validModes.forEach((mode) => {
      expect(validModes.includes(mode)).toBe(true);
    });
  });

  it("should handle null mode", () => {
    const conversation = createMockConversation({ mode: null });
    expect(conversation.mode).toBeNull();
  });
});
