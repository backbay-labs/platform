/**
 * Progress module repository.
 * Data access layer for progress metrics, streaks, and milestones.
 */
import type { Prisma } from "../../generated/client";
import { db } from "../../core/db";

interface FindProgressEntriesParams {
  userId: string;
  domainId?: string;
  objectiveId?: string;
  metric?: string;
  from?: Date;
  to?: Date;
  skip?: number;
  take?: number;
}

export const progressRepository = {
  // ─────────────────────────────────────────────────────────────
  // Aggregate Metrics
  // ─────────────────────────────────────────────────────────────

  /**
   * Get total questions answered by a user.
   */
  async getTotalQuestionsAnswered(userId: string): Promise<number> {
    return db.answer.count({
      where: {
        session: { userId },
      },
    });
  },

  /**
   * Get total time spent by a user (from completed sessions).
   */
  async getTotalTimeSpent(userId: string): Promise<number> {
    const result = await db.practiceSession.aggregate({
      where: {
        userId,
        status: "completed",
        duration: { not: null },
      },
      _sum: {
        duration: true,
      },
    });
    return result._sum.duration ?? 0;
  },

  /**
   * Get overall accuracy for a user.
   */
  async getOverallAccuracy(userId: string): Promise<number> {
    const stats = await db.answer.aggregate({
      where: {
        session: { userId },
      },
      _count: {
        id: true,
      },
    });

    const correct = await db.answer.count({
      where: {
        session: { userId },
        isCorrect: true,
      },
    });

    const total = stats._count.id;
    return total > 0 ? (correct / total) * 100 : 0;
  },

  /**
   * Get count of completed sessions.
   */
  async getSessionsCompleted(userId: string): Promise<number> {
    return db.practiceSession.count({
      where: {
        userId,
        status: "completed",
      },
    });
  },

  // ─────────────────────────────────────────────────────────────
  // Streaks
  // ─────────────────────────────────────────────────────────────

  /**
   * Get current streak from the Streak model.
   */
  async getCurrentStreak(userId: string): Promise<number> {
    // Try to get streak from the Streak model first
    const streak = await db.streak.findFirst({
      where: {
        userId,
        metric: "DAILY_STUDY",
        isActive: true,
      },
    });

    if (streak) {
      return streak.currentLength;
    }

    // Fall back to calculating from events/sessions
    return this.calculateCurrentStreak(userId);
  },

  /**
   * Get best streak.
   */
  async getBestStreak(userId: string): Promise<number> {
    const streak = await db.streak.findFirst({
      where: {
        userId,
        metric: "DAILY_STUDY",
      },
      orderBy: {
        bestLength: "desc",
      },
    });

    if (streak) {
      return streak.bestLength;
    }

    // Fall back to calculating from events/sessions
    return this.calculateBestStreak(userId);
  },

  /**
   * Calculate current streak from activity data.
   */
  async calculateCurrentStreak(userId: string): Promise<number> {
    // Get completed sessions, ordered by date
    const sessions = await db.practiceSession.findMany({
      where: {
        userId,
        status: "completed",
      },
      select: {
        endTime: true,
      },
      orderBy: {
        endTime: "desc",
      },
    });

    if (sessions.length === 0) return 0;

    // Calculate streak by checking consecutive days
    let streak = 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Group sessions by day
    const daySet = new Set<string>();
    for (const session of sessions) {
      if (session.endTime) {
        const day = new Date(session.endTime);
        day.setHours(0, 0, 0, 0);
        daySet.add(day.toISOString());
      }
    }

    const sortedDays = Array.from(daySet).sort().reverse();
    if (sortedDays.length === 0) return 0;

    // Check if there's activity today or yesterday (streak still active)
    const mostRecentDay = new Date(sortedDays[0]);
    const daysDiff = Math.floor(
      (today.getTime() - mostRecentDay.getTime()) / (1000 * 60 * 60 * 24)
    );

    if (daysDiff > 1) return 0; // Streak broken

    // Count consecutive days
    let currentDate = new Date(sortedDays[0]);
    for (const dayStr of sortedDays) {
      const day = new Date(dayStr);
      const diff = Math.floor(
        (currentDate.getTime() - day.getTime()) / (1000 * 60 * 60 * 24)
      );

      if (diff <= 1) {
        streak++;
        currentDate = day;
      } else {
        break;
      }
    }

    return streak;
  },

  /**
   * Calculate best historical streak.
   */
  async calculateBestStreak(userId: string): Promise<number> {
    const sessions = await db.practiceSession.findMany({
      where: {
        userId,
        status: "completed",
      },
      select: {
        endTime: true,
      },
      orderBy: {
        endTime: "asc",
      },
    });

    if (sessions.length === 0) return 0;

    // Group sessions by day
    const daySet = new Set<string>();
    for (const session of sessions) {
      if (session.endTime) {
        const day = new Date(session.endTime);
        day.setHours(0, 0, 0, 0);
        daySet.add(day.toISOString());
      }
    }

    const sortedDays = Array.from(daySet).sort();
    if (sortedDays.length === 0) return 0;

    let bestStreak = 1;
    let currentStreak = 1;
    let previousDay = new Date(sortedDays[0]);

    for (let i = 1; i < sortedDays.length; i++) {
      const currentDay = new Date(sortedDays[i]);
      const diff = Math.floor(
        (currentDay.getTime() - previousDay.getTime()) / (1000 * 60 * 60 * 24)
      );

      if (diff === 1) {
        currentStreak++;
        bestStreak = Math.max(bestStreak, currentStreak);
      } else {
        currentStreak = 1;
      }

      previousDay = currentDay;
    }

    return bestStreak;
  },

  /**
   * Get all streaks for a user.
   */
  async getUserStreaks(userId: string) {
    return db.streak.findMany({
      where: { userId },
      orderBy: { lastUpdatedAt: "desc" },
    });
  },

  /**
   * Update or create a streak.
   */
  async upsertStreak(userId: string, metric: string, currentLength: number) {
    const existing = await db.streak.findUnique({
      where: {
        userId_metric: { userId, metric },
      },
    });

    const now = new Date();

    if (existing) {
      return db.streak.update({
        where: { userId_metric: { userId, metric } },
        data: {
          currentLength,
          bestLength: Math.max(existing.bestLength, currentLength),
          isActive: currentLength > 0,
          lastUpdatedAt: now,
          endedAt: currentLength === 0 ? now : null,
        },
      });
    }

    return db.streak.create({
      data: {
        userId,
        metric,
        currentLength,
        bestLength: currentLength,
        isActive: currentLength > 0,
        startedAt: now,
        lastUpdatedAt: now,
      },
    });
  },

  // ─────────────────────────────────────────────────────────────
  // Domain-level Metrics
  // ─────────────────────────────────────────────────────────────

  /**
   * Get metrics per domain.
   */
  async getDomainMetrics(userId: string) {
    // Get all domains with user's activity
    const domains = await db.studyDomain.findMany({
      where: {
        isArchived: false,
      },
      select: {
        id: true,
        name: true,
        color: true,
        icon: true,
      },
    });

    const results = await Promise.all(
      domains.map(async (domain) => {
        // Get questions answered in this domain
        const answers = await db.answer.findMany({
          where: {
            session: { userId },
            question: {
              objective: { domainId: domain.id },
            },
          },
          select: {
            isCorrect: true,
            timeSpent: true,
          },
        });

        const questionsAnswered = answers.length;
        const correctAnswers = answers.filter((a) => a.isCorrect).length;
        const accuracy =
          questionsAnswered > 0
            ? (correctAnswers / questionsAnswered) * 100
            : 0;
        const timeSpent = answers.reduce((sum, a) => sum + a.timeSpent, 0);

        // Get mastery level from progress entries if available
        const masteryEntry = await db.progressEntry.findFirst({
          where: {
            userId,
            domainId: domain.id,
            metric: "MASTERY_LEVEL",
          },
          orderBy: { recordedAt: "desc" },
        });

        return {
          ...domain,
          questionsAnswered,
          correctAnswers,
          accuracy,
          timeSpent,
          masteryLevel: masteryEntry?.value ?? 0,
        };
      })
    );

    // Filter to only domains with activity
    return results.filter((d) => d.questionsAnswered > 0);
  },

  // ─────────────────────────────────────────────────────────────
  // Objective-level Metrics
  // ─────────────────────────────────────────────────────────────

  /**
   * Get metrics per objective.
   */
  async getObjectiveMetrics(params: { userId: string; domainId?: string }) {
    const where: Prisma.LearningObjectiveWhereInput = {
      isArchived: false,
    };

    if (params.domainId) {
      where.domainId = params.domainId;
    }

    const objectives = await db.learningObjective.findMany({
      where,
      select: {
        id: true,
        title: true,
        domainId: true,
        difficulty: true,
      },
    });

    const results = await Promise.all(
      objectives.map(async (objective) => {
        const answers = await db.answer.findMany({
          where: {
            session: { userId: params.userId },
            question: { objectiveId: objective.id },
          },
          select: {
            isCorrect: true,
            timeSpent: true,
          },
        });

        const questionsAnswered = answers.length;
        const correctAnswers = answers.filter((a) => a.isCorrect).length;
        const accuracy =
          questionsAnswered > 0
            ? (correctAnswers / questionsAnswered) * 100
            : 0;
        const timeSpent = answers.reduce((sum, a) => sum + a.timeSpent, 0);

        // Get mastery level
        const masteryEntry = await db.progressEntry.findFirst({
          where: {
            userId: params.userId,
            objectiveId: objective.id,
            metric: "MASTERY_LEVEL",
          },
          orderBy: { recordedAt: "desc" },
        });

        return {
          ...objective,
          questionsAnswered,
          correctAnswers,
          accuracy,
          timeSpent,
          masteryLevel: masteryEntry?.value ?? 0,
        };
      })
    );

    // Filter to only objectives with activity
    return results.filter((o) => o.questionsAnswered > 0);
  },

  // ─────────────────────────────────────────────────────────────
  // Milestones
  // ─────────────────────────────────────────────────────────────

  /**
   * Get user's achieved milestones.
   */
  async getAchievedMilestones(userId: string) {
    return db.userMilestone.findMany({
      where: { userId },
      include: {
        milestone: true,
      },
      orderBy: { achievedAt: "desc" },
    });
  },

  /**
   * Get all available milestones with user's progress.
   */
  async getMilestonesWithProgress(userId: string) {
    const milestones = await db.milestone.findMany({
      orderBy: { name: "asc" },
    });

    const achieved = await db.userMilestone.findMany({
      where: { userId },
      select: { milestoneId: true, achievedAt: true },
    });

    const achievedMap = new Map(
      achieved.map((a) => [a.milestoneId, a.achievedAt])
    );

    return milestones.map((m) => ({
      ...m,
      achieved: achievedMap.has(m.id),
      achievedAt: achievedMap.get(m.id) ?? null,
    }));
  },

  /**
   * Award a milestone to a user.
   */
  async awardMilestone(
    userId: string,
    milestoneId: string,
    metadata?: Record<string, unknown>
  ) {
    const existing = await db.userMilestone.findUnique({
      where: {
        userId_milestoneId: { userId, milestoneId },
      },
    });

    if (existing) {
      return existing;
    }

    return db.userMilestone.create({
      data: {
        userId,
        milestoneId,
        achievedAt: new Date(),
        metadata: (metadata ?? {}) as Prisma.InputJsonValue,
      },
      include: {
        milestone: true,
      },
    });
  },

  // ─────────────────────────────────────────────────────────────
  // Progress Entries
  // ─────────────────────────────────────────────────────────────

  /**
   * Find progress entries.
   */
  async findProgressEntries(params: FindProgressEntriesParams) {
    const where: Prisma.ProgressEntryWhereInput = {
      userId: params.userId,
    };

    if (params.domainId) {
      where.domainId = params.domainId;
    }
    if (params.objectiveId) {
      where.objectiveId = params.objectiveId;
    }
    if (params.metric) {
      where.metric = params.metric;
    }
    if (params.from || params.to) {
      where.recordedAt = {};
      if (params.from) {
        where.recordedAt.gte = params.from;
      }
      if (params.to) {
        where.recordedAt.lte = params.to;
      }
    }

    return db.progressEntry.findMany({
      where,
      skip: params.skip,
      take: params.take,
      orderBy: { recordedAt: "desc" },
    });
  },

  /**
   * Create a progress entry.
   */
  async createProgressEntry(params: {
    userId: string;
    metric: string;
    value: number;
    domainId?: string;
    objectiveId?: string;
    aggregationWindow?: string;
    metadata?: Record<string, unknown>;
  }) {
    return db.progressEntry.create({
      data: {
        userId: params.userId,
        metric: params.metric,
        value: params.value,
        domainId: params.domainId,
        objectiveId: params.objectiveId,
        aggregationWindow: params.aggregationWindow,
        metadata: (params.metadata ?? {}) as Prisma.InputJsonValue,
        recordedAt: new Date(),
      },
    });
  },

  // ─────────────────────────────────────────────────────────────
  // Activity Summary
  // ─────────────────────────────────────────────────────────────

  /**
   * Get activity summary for a date range.
   */
  async getActivitySummary(userId: string, from: Date, to: Date) {
    const sessions = await db.practiceSession.findMany({
      where: {
        userId,
        status: "completed",
        endTime: {
          gte: from,
          lte: to,
        },
      },
      select: {
        endTime: true,
        duration: true,
        score: true,
        _count: {
          select: { answers: true },
        },
      },
    });

    // Group by day
    const dailyStats: Record<
      string,
      { sessions: number; duration: number; questions: number; score: number }
    > = {};

    for (const session of sessions) {
      if (!session.endTime) continue;

      const day = session.endTime.toISOString().split("T")[0];
      if (!dailyStats[day]) {
        dailyStats[day] = { sessions: 0, duration: 0, questions: 0, score: 0 };
      }

      dailyStats[day].sessions++;
      dailyStats[day].duration += session.duration ?? 0;
      dailyStats[day].questions += session._count.answers;
      dailyStats[day].score += session.score ?? 0;
    }

    // Calculate averages
    const days = Object.keys(dailyStats);
    for (const day of days) {
      if (dailyStats[day].sessions > 0) {
        dailyStats[day].score /= dailyStats[day].sessions;
      }
    }

    return {
      from,
      to,
      totalDays: days.length,
      dailyStats,
    };
  },
};
