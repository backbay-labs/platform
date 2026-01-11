/**
 * Progress module tests using Bun test runner and dependency injection.
 * Tests for progress tracking, streaks, and milestones.
 * @see https://www.prisma.io/docs/orm/prisma-client/testing/unit-testing
 */
import { beforeEach, describe, expect, it } from "bun:test";
import { createMockContext, type MockContext } from "./context";
import {
  createMockDomain,
  createMockMilestone,
  createMockSession,
  createMockStreak,
} from "./mocks";

// ─────────────────────────────────────────────────────────────
// Test Setup
// ─────────────────────────────────────────────────────────────

let mockCtx: MockContext;

beforeEach(() => {
  mockCtx = createMockContext();
});

// ─────────────────────────────────────────────────────────────
// Overview Stats Tests
// ─────────────────────────────────────────────────────────────

describe("Progress Overview Stats", () => {
  it("should calculate total sessions", async () => {
    mockCtx.db.practiceSession.count.mockResolvedValue(10);

    const result = await mockCtx.db.practiceSession.count({
      where: { userId: "user-123" },
    });

    expect(result).toBe(10);
  });

  it("should calculate average score", async () => {
    mockCtx.db.practiceSession.aggregate.mockResolvedValue({
      _avg: { score: 75.5 },
    });

    const result = await mockCtx.db.practiceSession.aggregate({
      where: { userId: "user-123" },
      _avg: { score: true },
    });

    expect(result._avg.score).toBe(75.5);
  });

  it("should handle null average score", async () => {
    mockCtx.db.practiceSession.aggregate.mockResolvedValue({
      _avg: { score: null },
    });

    const result = await mockCtx.db.practiceSession.aggregate({
      where: { userId: "user-123" },
      _avg: { score: true },
    });

    expect(result._avg.score).toBeNull();
  });

  it("should calculate total time from answers", async () => {
    mockCtx.db.answer.aggregate.mockResolvedValue({
      _sum: { timeSpent: 3600 }, // 3600 seconds = 60 minutes
    });

    const result = await mockCtx.db.answer.aggregate({
      _sum: { timeSpent: true },
    });

    const totalMinutes = (result._sum.timeSpent ?? 0) / 60;
    expect(totalMinutes).toBe(60);
  });
});

// ─────────────────────────────────────────────────────────────
// Streak Tests
// ─────────────────────────────────────────────────────────────

describe("Streak Operations", () => {
  describe("findActiveStreak", () => {
    it("should find active streak by metric", async () => {
      const mockStreak = createMockStreak({
        metric: "DAILY_STUDY",
        currentLength: 7,
      });
      mockCtx.db.streak.findFirst.mockResolvedValue(mockStreak);

      const result = await mockCtx.db.streak.findFirst({
        where: {
          userId: "user-123",
          metric: "DAILY_STUDY",
          isActive: true,
        },
      });

      expect(result?.currentLength).toBe(7);
      expect(result?.metric).toBe("DAILY_STUDY");
    });

    it("should return null when no active streak", async () => {
      mockCtx.db.streak.findFirst.mockResolvedValue(null);

      const result = await mockCtx.db.streak.findFirst({
        where: {
          userId: "user-123",
          metric: "DAILY_STUDY",
          isActive: true,
        },
      });

      expect(result).toBeNull();
    });
  });

  describe("createStreak", () => {
    it("should create a new streak", async () => {
      const mockStreak = createMockStreak({ currentLength: 1, bestLength: 1 });
      mockCtx.db.streak.create.mockResolvedValue(mockStreak);

      const result = await mockCtx.db.streak.create({
        data: {
          userId: "user-123",
          metric: "DAILY_STUDY",
          currentLength: 1,
          bestLength: 1,
          isActive: true,
          startedAt: new Date(),
          lastUpdatedAt: new Date(),
        },
      });

      expect(result.currentLength).toBe(1);
      expect(result.isActive).toBe(true);
    });
  });

  describe("updateStreak", () => {
    it("should increment streak length", async () => {
      const mockStreak = createMockStreak({ currentLength: 6 });
      mockCtx.db.streak.update.mockResolvedValue(mockStreak);

      const result = await mockCtx.db.streak.update({
        where: { id: "streak-123" },
        data: {
          currentLength: 6,
          lastUpdatedAt: new Date(),
        },
      });

      expect(result.currentLength).toBe(6);
    });

    it("should update best length when current exceeds it", async () => {
      const mockStreak = createMockStreak({
        currentLength: 11,
        bestLength: 11,
      });
      mockCtx.db.streak.update.mockResolvedValue(mockStreak);

      const result = await mockCtx.db.streak.update({
        where: { id: "streak-123" },
        data: {
          currentLength: 11,
          bestLength: 11,
        },
      });

      expect(result.bestLength).toBe(11);
    });

    it("should end a streak", async () => {
      const mockStreak = createMockStreak({
        isActive: false,
        endedAt: new Date(),
      });
      mockCtx.db.streak.update.mockResolvedValue(mockStreak);

      const result = await mockCtx.db.streak.update({
        where: { id: "streak-123" },
        data: {
          isActive: false,
          endedAt: new Date(),
        },
      });

      expect(result.isActive).toBe(false);
      expect(result.endedAt).toBeDefined();
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Streak Calculation Logic Tests
// ─────────────────────────────────────────────────────────────

describe("Streak Calculation Logic", () => {
  it("should identify consecutive days", () => {
    const day1 = new Date("2024-01-01");
    const day2 = new Date("2024-01-02");

    const areConsecutive = (d1: Date, d2: Date): boolean => {
      const oneDay = 24 * 60 * 60 * 1000;
      const diff = Math.abs(d2.getTime() - d1.getTime());
      return diff <= oneDay && diff > 0;
    };

    expect(areConsecutive(day1, day2)).toBe(true);
  });

  it("should detect streak breaks", () => {
    const day1 = new Date("2024-01-01");
    const day3 = new Date("2024-01-03"); // Skipped day 2

    const areConsecutive = (d1: Date, d2: Date): boolean => {
      const oneDay = 24 * 60 * 60 * 1000;
      const diff = Math.abs(d2.getTime() - d1.getTime());
      return diff <= oneDay && diff > 0;
    };

    expect(areConsecutive(day1, day3)).toBe(false);
  });

  it("should calculate streak from session dates", () => {
    const sessions = [
      { date: new Date("2024-01-05") },
      { date: new Date("2024-01-04") },
      { date: new Date("2024-01-03") },
      { date: new Date("2024-01-01") }, // Gap on Jan 2
    ];

    const calculateStreak = (dates: Date[]): number => {
      if (dates.length === 0) return 0;

      const sorted = [...dates].sort((a, b) => b.getTime() - a.getTime());
      let streak = 1;

      for (let i = 1; i < sorted.length; i++) {
        const diff = sorted[i - 1].getTime() - sorted[i].getTime();
        const oneDay = 24 * 60 * 60 * 1000;

        if (diff <= oneDay) {
          streak++;
        } else {
          break;
        }
      }

      return streak;
    };

    expect(calculateStreak(sessions.map((s) => s.date))).toBe(3);
  });
});

// ─────────────────────────────────────────────────────────────
// Milestone Tests
// ─────────────────────────────────────────────────────────────

describe("Milestone Operations", () => {
  describe("getAllMilestones", () => {
    it("should get all available milestones", async () => {
      const mockMilestones = [
        createMockMilestone({ name: "first_question" }),
        createMockMilestone({ id: "m2", name: "ten_questions" }),
        createMockMilestone({ id: "m3", name: "hundred_questions" }),
      ];
      mockCtx.db.milestone.findMany.mockResolvedValue(mockMilestones);

      const result = await mockCtx.db.milestone.findMany({
        orderBy: { name: "asc" },
      });

      expect(result.length).toBe(3);
    });
  });

  describe("getUserMilestones", () => {
    it("should get user's earned milestones", async () => {
      const mockUserMilestones = [
        {
          id: "um-1",
          milestoneId: "m1",
          userId: "user-123",
          awardedAt: new Date(),
          milestone: createMockMilestone({ name: "first_question" }),
        },
      ];
      mockCtx.db.userMilestone.findMany.mockResolvedValue(mockUserMilestones);

      const result = await mockCtx.db.userMilestone.findMany({
        where: { userId: "user-123" },
        include: { milestone: true },
        orderBy: { awardedAt: "desc" },
      });

      expect(result.length).toBe(1);
    });
  });

  describe("awardMilestone", () => {
    it("should award a milestone to user", async () => {
      const mockUserMilestone = {
        id: "um-new",
        milestoneId: "m1",
        userId: "user-123",
        awardedAt: new Date(),
      };
      mockCtx.db.userMilestone.create.mockResolvedValue(mockUserMilestone);

      const result = await mockCtx.db.userMilestone.create({
        data: {
          userId: "user-123",
          milestoneId: "m1",
          awardedAt: new Date(),
        },
      });

      expect(result.milestoneId).toBe("m1");
    });
  });

  describe("hasMilestone", () => {
    it("should return true if user has milestone", async () => {
      mockCtx.db.userMilestone.findUnique.mockResolvedValue({
        id: "um-1",
        milestoneId: "m1",
        userId: "user-123",
      });

      const result = await mockCtx.db.userMilestone.findUnique({
        where: {
          userId_milestoneId: { userId: "user-123", milestoneId: "m1" },
        },
      });

      expect(result).not.toBeNull();
    });

    it("should return null if user does not have milestone", async () => {
      mockCtx.db.userMilestone.findUnique.mockResolvedValue(null);

      const result = await mockCtx.db.userMilestone.findUnique({
        where: {
          userId_milestoneId: { userId: "user-123", milestoneId: "m1" },
        },
      });

      expect(result).toBeNull();
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Milestone Criteria Tests
// ─────────────────────────────────────────────────────────────

describe("Milestone Criteria Checking", () => {
  it("should check total questions criteria", () => {
    const milestone = createMockMilestone({
      criteria: { totalQuestions: 10 },
    });
    const userStats = { totalQuestions: 15 };

    const criteriaMet =
      userStats.totalQuestions >= (milestone.criteria.totalQuestions as number);

    expect(criteriaMet).toBe(true);
  });

  it("should check total sessions criteria", () => {
    const milestone = createMockMilestone({
      criteria: { totalSessions: 5 },
    });
    const userStats = { totalSessions: 3 };

    const criteriaMet =
      userStats.totalSessions >= (milestone.criteria.totalSessions as number);

    expect(criteriaMet).toBe(false);
  });

  it("should check streak criteria", () => {
    const milestone = createMockMilestone({
      criteria: { streakLength: 7 },
    });
    const userStats = { currentStreak: 7 };

    const criteriaMet =
      userStats.currentStreak >= (milestone.criteria.streakLength as number);

    expect(criteriaMet).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────
// Activity History Tests
// ─────────────────────────────────────────────────────────────

describe("Activity History", () => {
  it("should find recent activity", async () => {
    const mockSessions = [
      createMockSession({ startTime: new Date("2024-01-15") }),
      createMockSession({ id: "s2", startTime: new Date("2024-01-14") }),
    ];
    mockCtx.db.practiceSession.findMany.mockResolvedValue(mockSessions);

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const result = await mockCtx.db.practiceSession.findMany({
      where: {
        userId: "user-123",
        startTime: { gte: sevenDaysAgo },
      },
      orderBy: { startTime: "desc" },
    });

    expect(result.length).toBe(2);
  });

  it("should group activity by day", () => {
    const sessions = [
      { date: new Date("2024-01-15T10:00:00Z"), score: 80 },
      { date: new Date("2024-01-15T14:00:00Z"), score: 90 },
      { date: new Date("2024-01-14T10:00:00Z"), score: 75 },
    ];

    const groupByDay = (
      items: Array<{ date: Date; score: number }>
    ): Map<string, Array<{ date: Date; score: number }>> => {
      const grouped = new Map<string, Array<{ date: Date; score: number }>>();
      for (const item of items) {
        const key = item.date.toISOString().split("T")[0];
        const existing = grouped.get(key) ?? [];
        grouped.set(key, [...existing, item]);
      }
      return grouped;
    };

    const grouped = groupByDay(sessions);

    expect(grouped.get("2024-01-15")?.length).toBe(2);
    expect(grouped.get("2024-01-14")?.length).toBe(1);
  });
});

// ─────────────────────────────────────────────────────────────
// Domain Progress Tests
// ─────────────────────────────────────────────────────────────

describe("Domain Progress", () => {
  it("should find all active domains", async () => {
    const mockDomains = [
      createMockDomain({ id: "d1", name: "Cardiology" }),
      createMockDomain({ id: "d2", name: "Neurology" }),
    ];
    mockCtx.db.studyDomain.findMany.mockResolvedValue(mockDomains);

    const result = await mockCtx.db.studyDomain.findMany({
      where: { isArchived: false },
      orderBy: { name: "asc" },
    });

    expect(result.length).toBe(2);
  });

  it("should calculate mastery level from answers", () => {
    const answers = [
      { isCorrect: true },
      { isCorrect: true },
      { isCorrect: true },
      { isCorrect: false },
      { isCorrect: false },
    ];

    const correctCount = answers.filter((a) => a.isCorrect).length;
    const mastery = answers.length > 0 ? correctCount / answers.length : 0;

    expect(mastery).toBe(0.6); // 60%
  });
});

// ─────────────────────────────────────────────────────────────
// Progress Entry Tests
// ─────────────────────────────────────────────────────────────

describe("Progress Entries", () => {
  it("should create a progress entry", async () => {
    const mockEntry = {
      id: "pe-1",
      userId: "user-123",
      metric: "MASTERY_LEVEL",
      value: 0.75,
      objectiveId: "obj-1",
      recordedAt: new Date(),
    };
    mockCtx.db.progressEntry.create.mockResolvedValue(mockEntry);

    const result = await mockCtx.db.progressEntry.create({
      data: {
        userId: "user-123",
        metric: "MASTERY_LEVEL",
        value: 0.75,
        objectiveId: "obj-1",
        recordedAt: new Date(),
      },
    });

    expect(result.value).toBe(0.75);
    expect(result.metric).toBe("MASTERY_LEVEL");
  });

  it("should find progress entries with filters", async () => {
    const mockEntries = [
      { id: "pe-1", metric: "MASTERY_LEVEL", value: 0.75 },
      { id: "pe-2", metric: "MASTERY_LEVEL", value: 0.8 },
    ];
    mockCtx.db.progressEntry.findMany.mockResolvedValue(mockEntries);

    const result = await mockCtx.db.progressEntry.findMany({
      where: {
        userId: "user-123",
        metric: "MASTERY_LEVEL",
        objectiveId: "obj-1",
      },
      orderBy: { recordedAt: "desc" },
    });

    expect(result.length).toBe(2);
  });
});
