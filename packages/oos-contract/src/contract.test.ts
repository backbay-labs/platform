/**
 * Type-level tests for @oos/contract.
 * These tests verify that types are correctly exported and usable.
 * Run with: bun test
 */
import { describe, it, expect } from "bun:test";
import type {
  // Common
  PaginatedResponse,
  // Mission
  MissionStatus,
  MissionMode,
  MissionSeason,
  MissionSummary,
  // Progress
  ProgressSummary,
  ProgressOverview,
  DomainProgress,
  ObjectiveProgress,
  MasteryLevel,
  StreakInfo,
  StreaksResponse,
  Milestone,
  // Content
  Domain,
  Topic,
  Objective,
  Question,
  QuestionType,
  QuestionDifficulty,
  Resource,
  ResourceType,
  Tag,
  // Practice
  SessionStatus,
  PracticeSession,
  Answer,
  PracticeEvent,
  EventType,
  StartSessionRequest,
  SubmitAnswerRequest,
  // Agent
  Conversation,
  ConversationIntent,
  ConversationMode,
  ConversationStatus,
  Message,
  MessageRole,
  LLMCall,
  LLMStats,
  Recommendation,
  RecommendationType,
  RecommendationStatus,
  PromptType,
  StartConversationRequest,
  UpdateConversationRequest,
  SendMessageRequest,
  SendMessageResponse,
  AcceptRecommendationResponse,
  // System
  HealthResponse,
  HealthStatus,
  DatabaseStatus,
  ReadyResponse,
  LiveResponse,
} from "./index";

describe("@oos/contract types", () => {
  describe("Common types", () => {
    it("PaginatedResponse has correct shape", () => {
      const paginated: PaginatedResponse<{ id: string }> = {
        data: [{ id: "1" }],
        pagination: {
          total: 1,
          page: 1,
          pageSize: 10,
          totalPages: 1,
          hasNext: false,
          hasPrev: false,
        },
      };
      expect(paginated.data).toHaveLength(1);
      expect(paginated.pagination.total).toBe(1);
    });
  });

  describe("Mission types", () => {
    it("MissionStatus accepts valid values", () => {
      const statuses: MissionStatus[] = ["active", "completed", "paused", "archived"];
      expect(statuses).toHaveLength(4);
    });

    it("MissionSummary has required fields", () => {
      const mission: MissionSummary = {
        id: "m1",
        userId: "u1",
        title: "Test Mission",
        description: null,
        status: "active",
        startDate: "2024-01-01T00:00:00Z",
        endDate: null,
        domainIds: [],
        objectiveIds: [],
        createdAt: "2024-01-01T00:00:00Z",
        updatedAt: "2024-01-01T00:00:00Z",
      };
      expect(mission.id).toBe("m1");
    });
  });

  describe("Progress types", () => {
    it("MasteryLevel accepts valid values", () => {
      const levels: MasteryLevel[] = ["none", "learning", "familiar", "mastered"];
      expect(levels).toHaveLength(4);
    });

    it("ProgressOverview has required fields", () => {
      const overview: ProgressOverview = {
        totalQuestions: 100,
        totalTimeSpent: 3600,
        accuracy: 0.85,
        currentStreak: 5,
        sessionsCompleted: 10,
      };
      expect(overview.accuracy).toBe(0.85);
    });
  });

  describe("Content types", () => {
    it("QuestionType accepts valid values", () => {
      const types: QuestionType[] = [
        "MULTIPLE_CHOICE",
        "TRUE_FALSE",
        "SHORT_ANSWER",
        "ESSAY",
        "CASE_STEP",
      ];
      expect(types).toHaveLength(5);
    });

    it("Domain has required fields", () => {
      const domain: Domain = {
        id: "d1",
        name: "Test Domain",
        description: null,
        color: "#000000",
        icon: null,
        createdAt: "2024-01-01T00:00:00Z",
        updatedAt: "2024-01-01T00:00:00Z",
      };
      expect(domain.name).toBe("Test Domain");
    });
  });

  describe("Practice types", () => {
    it("SessionStatus accepts valid values", () => {
      const statuses: SessionStatus[] = ["in_progress", "completed", "abandoned"];
      expect(statuses).toHaveLength(3);
    });

    it("StartSessionRequest is optional", () => {
      const request: StartSessionRequest = {};
      expect(request).toEqual({});
    });
  });

  describe("Agent types", () => {
    it("ConversationIntent accepts valid values", () => {
      const intents: ConversationIntent[] = [
        "EXPLAIN_CONCEPT",
        "GENERATE_QUIZ",
        "REVIEW_SESSION",
        "PLAN_WEEK",
        "GENERAL",
      ];
      expect(intents).toHaveLength(5);
    });

    it("Message has required fields", () => {
      const message: Message = {
        id: "msg1",
        conversationId: "c1",
        role: "user",
        content: "Hello",
        metadata: null,
        createdAt: "2024-01-01T00:00:00Z",
      };
      expect(message.role).toBe("user");
    });
  });

  describe("System types", () => {
    it("HealthStatus accepts valid values", () => {
      const statuses: HealthStatus[] = ["healthy", "degraded", "unhealthy"];
      expect(statuses).toHaveLength(3);
    });

    it("HealthResponse has required fields", () => {
      const health: HealthResponse = {
        status: "healthy",
        timestamp: "2024-01-01T00:00:00Z",
        version: "1.0.0",
        database: "connected",
        uptime: 3600,
      };
      expect(health.status).toBe("healthy");
    });
  });
});

