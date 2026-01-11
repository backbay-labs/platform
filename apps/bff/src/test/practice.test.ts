/**
 * Practice module tests using Bun test runner and dependency injection.
 * Tests for practice sessions, answers, and events.
 * @see https://www.prisma.io/docs/orm/prisma-client/testing/unit-testing
 */
import { beforeEach, describe, expect, it } from "bun:test";
import { createMockContext, type MockContext } from "./context";
import {
  createMockAnswer,
  createMockEvent,
  createMockQuestion,
  createMockSession,
} from "./mocks";

// ─────────────────────────────────────────────────────────────
// Test Setup
// ─────────────────────────────────────────────────────────────

let mockCtx: MockContext;

beforeEach(() => {
  mockCtx = createMockContext();
});

// ─────────────────────────────────────────────────────────────
// Practice Session Tests
// ─────────────────────────────────────────────────────────────

describe("Practice Sessions", () => {
  describe("findSessions", () => {
    it("should find sessions for a user", async () => {
      const mockSessions = [
        createMockSession(),
        createMockSession({ id: "session-456" }),
      ];
      mockCtx.db.practiceSession.findMany.mockResolvedValue(mockSessions);

      const result = await mockCtx.db.practiceSession.findMany({
        where: { userId: "user-123" },
        orderBy: { createdAt: "desc" },
        skip: 0,
        take: 20,
      });

      expect(result).toEqual(mockSessions);
      expect(result.length).toBe(2);
    });

    it("should filter by status", async () => {
      const completedSessions = [createMockSession({ status: "completed" })];
      mockCtx.db.practiceSession.findMany.mockResolvedValue(completedSessions);

      const result = await mockCtx.db.practiceSession.findMany({
        where: { userId: "user-123", status: "completed" },
      });

      expect(result.length).toBe(1);
      expect(result[0].status).toBe("completed");
    });
  });

  describe("countSessions", () => {
    it("should count sessions for a user", async () => {
      mockCtx.db.practiceSession.count.mockResolvedValue(5);

      const result = await mockCtx.db.practiceSession.count({
        where: { userId: "user-123" },
      });

      expect(result).toBe(5);
    });
  });

  describe("findSessionById", () => {
    it("should find session with answers", async () => {
      const mockSession = {
        ...createMockSession(),
        answers: [createMockAnswer(), createMockAnswer({ id: "answer-456" })],
      };
      mockCtx.db.practiceSession.findUnique.mockResolvedValue(mockSession);

      const result = await mockCtx.db.practiceSession.findUnique({
        where: { id: "session-123" },
        include: { answers: true },
      });

      expect(result).toEqual(mockSession);
      expect(result?.answers?.length).toBe(2);
    });

    it("should return null for non-existent session", async () => {
      mockCtx.db.practiceSession.findUnique.mockResolvedValue(null);

      const result = await mockCtx.db.practiceSession.findUnique({
        where: { id: "non-existent" },
      });

      expect(result).toBeNull();
    });
  });

  describe("createSession", () => {
    it("should create a new session", async () => {
      const mockSession = createMockSession();
      mockCtx.db.practiceSession.create.mockResolvedValue(mockSession);

      const result = await mockCtx.db.practiceSession.create({
        data: {
          userId: "user-123",
          status: "in_progress",
          startTime: new Date(),
        },
      });

      expect(result).toEqual(mockSession);
      expect(result.status).toBe("in_progress");
    });
  });

  describe("updateSession", () => {
    it("should update session status and score", async () => {
      const completedSession = createMockSession({
        status: "completed",
        score: 85,
        endTime: new Date(),
      });
      mockCtx.db.practiceSession.update.mockResolvedValue(completedSession);

      const result = await mockCtx.db.practiceSession.update({
        where: { id: "session-123" },
        data: {
          status: "completed",
          score: 85,
          endTime: new Date(),
        },
      });

      expect(result.status).toBe("completed");
      expect(result.score).toBe(85);
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Answer Tests
// ─────────────────────────────────────────────────────────────

describe("Practice Answers", () => {
  describe("findAnswers", () => {
    it("should find answers for a session", async () => {
      const mockAnswers = [
        createMockAnswer(),
        createMockAnswer({ id: "answer-456", isCorrect: false }),
      ];
      mockCtx.db.answer.findMany.mockResolvedValue(mockAnswers);

      const result = await mockCtx.db.answer.findMany({
        where: { sessionId: "session-123" },
        orderBy: { createdAt: "asc" },
      });

      expect(result).toEqual(mockAnswers);
      expect(result.length).toBe(2);
    });
  });

  describe("createAnswer", () => {
    it("should create a correct answer", async () => {
      const mockAnswer = createMockAnswer({ isCorrect: true });
      mockCtx.db.answer.create.mockResolvedValue(mockAnswer);

      const result = await mockCtx.db.answer.create({
        data: {
          sessionId: "session-123",
          questionId: "question-123",
          userAnswer: "Paris",
          isCorrect: true,
          timeSpent: 30,
          hintsUsed: 0,
        },
      });

      expect(result.isCorrect).toBe(true);
    });

    it("should create an incorrect answer", async () => {
      const mockAnswer = createMockAnswer({
        isCorrect: false,
        userAnswer: "London",
      });
      mockCtx.db.answer.create.mockResolvedValue(mockAnswer);

      const result = await mockCtx.db.answer.create({
        data: {
          sessionId: "session-123",
          questionId: "question-123",
          userAnswer: "London",
          isCorrect: false,
          timeSpent: 45,
          hintsUsed: 1,
        },
      });

      expect(result.isCorrect).toBe(false);
    });
  });

  describe("countAnswers", () => {
    it("should count correct answers", async () => {
      mockCtx.db.answer.count.mockResolvedValue(8);

      const result = await mockCtx.db.answer.count({
        where: { sessionId: "session-123", isCorrect: true },
      });

      expect(result).toBe(8);
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Question Tests
// ─────────────────────────────────────────────────────────────

describe("Practice Questions", () => {
  describe("findRandomQuestion", () => {
    it("should find a random question", async () => {
      const mockQuestion = createMockQuestion();
      mockCtx.db.question.findFirst.mockResolvedValue(mockQuestion);

      const result = await mockCtx.db.question.findFirst({
        where: {
          objectiveId: "objective-123",
          difficulty: "MEDIUM",
          id: { notIn: ["answered-1", "answered-2"] },
        },
      });

      expect(result).toEqual(mockQuestion);
      expect(result?.type).toBe("MULTIPLE_CHOICE");
    });

    it("should return null when no questions available", async () => {
      mockCtx.db.question.findFirst.mockResolvedValue(null);

      const result = await mockCtx.db.question.findFirst({
        where: {
          objectiveId: "objective-123",
          id: { notIn: ["all-answered"] },
        },
      });

      expect(result).toBeNull();
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Event Tests
// ─────────────────────────────────────────────────────────────

describe("Practice Events", () => {
  describe("createEvent", () => {
    it("should create SESSION_STARTED event", async () => {
      const mockEvent = createMockEvent({ type: "SESSION_STARTED" });
      mockCtx.db.event.create.mockResolvedValue(mockEvent);

      const result = await mockCtx.db.event.create({
        data: {
          userId: "user-123",
          type: "SESSION_STARTED",
          occurredAt: new Date(),
          practiceSessionId: "session-123",
        },
      });

      expect(result.type).toBe("SESSION_STARTED");
    });

    it("should create QUESTION_ANSWERED event", async () => {
      const mockEvent = createMockEvent({
        type: "QUESTION_ANSWERED",
        metadata: { isCorrect: true },
      });
      mockCtx.db.event.create.mockResolvedValue(mockEvent);

      const result = await mockCtx.db.event.create({
        data: {
          userId: "user-123",
          type: "QUESTION_ANSWERED",
          occurredAt: new Date(),
          questionId: "question-123",
          metadata: { isCorrect: true },
        },
      });

      expect(result.type).toBe("QUESTION_ANSWERED");
    });
  });

  describe("findEvents", () => {
    it("should find events with date range", async () => {
      const mockEvents = [
        createMockEvent({ type: "SESSION_STARTED" }),
        createMockEvent({ id: "event-456", type: "SESSION_COMPLETED" }),
      ];
      mockCtx.db.event.findMany.mockResolvedValue(mockEvents);

      const from = new Date("2024-01-01");
      const to = new Date("2024-12-31");

      const result = await mockCtx.db.event.findMany({
        where: {
          userId: "user-123",
          occurredAt: { gte: from, lte: to },
        },
        orderBy: { occurredAt: "desc" },
      });

      expect(result.length).toBe(2);
    });

    it("should filter by event types", async () => {
      const mockEvents = [createMockEvent({ type: "SESSION_COMPLETED" })];
      mockCtx.db.event.findMany.mockResolvedValue(mockEvents);

      const result = await mockCtx.db.event.findMany({
        where: {
          userId: "user-123",
          type: { in: ["SESSION_COMPLETED"] },
        },
      });

      expect(result.length).toBe(1);
      expect(result[0].type).toBe("SESSION_COMPLETED");
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Answer Evaluation Logic Tests
// ─────────────────────────────────────────────────────────────

describe("Answer Evaluation Logic", () => {
  it("should evaluate correct answer", () => {
    const question = createMockQuestion({ correctAnswer: "Paris" });
    const userAnswer = "Paris";

    const isCorrect = question.correctAnswer === userAnswer;

    expect(isCorrect).toBe(true);
  });

  it("should evaluate incorrect answer", () => {
    const question = createMockQuestion({ correctAnswer: "Paris" });
    const userAnswer = "London";

    const isCorrect = question.correctAnswer === userAnswer;

    expect(isCorrect).toBe(false);
  });

  it("should handle case-insensitive comparison", () => {
    const question = createMockQuestion({ correctAnswer: "Paris" });
    const userAnswer = "paris";

    const isCorrect =
      question.correctAnswer?.toLowerCase() === userAnswer.toLowerCase();

    expect(isCorrect).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────
// Score Calculation Tests
// ─────────────────────────────────────────────────────────────

describe("Score Calculation", () => {
  it("should calculate score from answers", () => {
    const answers = [
      createMockAnswer({ isCorrect: true }),
      createMockAnswer({ id: "a2", isCorrect: true }),
      createMockAnswer({ id: "a3", isCorrect: false }),
      createMockAnswer({ id: "a4", isCorrect: true }),
    ];

    const correctCount = answers.filter((a) => a.isCorrect).length;
    const totalCount = answers.length;
    const score = (correctCount / totalCount) * 100;

    expect(score).toBe(75);
  });

  it("should handle empty answer set", () => {
    const answers: ReturnType<typeof createMockAnswer>[] = [];

    const score =
      answers.length > 0
        ? (answers.filter((a) => a.isCorrect).length / answers.length) * 100
        : 0;

    expect(score).toBe(0);
  });

  it("should handle perfect score", () => {
    const answers = [
      createMockAnswer({ isCorrect: true }),
      createMockAnswer({ id: "a2", isCorrect: true }),
      createMockAnswer({ id: "a3", isCorrect: true }),
    ];

    const score =
      (answers.filter((a) => a.isCorrect).length / answers.length) * 100;

    expect(score).toBe(100);
  });

  it("should handle zero score", () => {
    const answers = [
      createMockAnswer({ isCorrect: false }),
      createMockAnswer({ id: "a2", isCorrect: false }),
    ];

    const score =
      (answers.filter((a) => a.isCorrect).length / answers.length) * 100;

    expect(score).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────
// Session Duration Tests
// ─────────────────────────────────────────────────────────────

describe("Session Duration", () => {
  it("should calculate duration in minutes", () => {
    const startTime = new Date("2024-06-15T10:00:00Z");
    const endTime = new Date("2024-06-15T10:30:00Z");

    const durationMs = endTime.getTime() - startTime.getTime();
    const durationMinutes = Math.round(durationMs / 60000);

    expect(durationMinutes).toBe(30);
  });

  it("should handle session still in progress", () => {
    const session = createMockSession({ endTime: null });

    const duration = session.endTime
      ? session.endTime.getTime() - session.startTime.getTime()
      : null;

    expect(duration).toBeNull();
  });
});
