/**
 * Progress module service.
 * Business logic for progress metrics, streaks, and milestones.
 */
import { progressRepository } from "./progress.repository";
import { NotFoundError } from "../../core/errors";

interface GetObjectiveProgressParams {
  userId: string;
  domainId?: string;
}

interface GetActivitySummaryParams {
  userId: string;
  from?: string;
  to?: string;
}

export const progressService = {
  // ─────────────────────────────────────────────────────────────
  // Overview Metrics
  // ─────────────────────────────────────────────────────────────

  /**
   * Get overall progress overview for a user.
   */
  async getOverview(userId: string) {
    const [
      totalQuestions,
      totalTimeSpent,
      accuracy,
      currentStreak,
      sessionsCompleted,
    ] = await Promise.all([
      progressRepository.getTotalQuestionsAnswered(userId),
      progressRepository.getTotalTimeSpent(userId),
      progressRepository.getOverallAccuracy(userId),
      progressRepository.getCurrentStreak(userId),
      progressRepository.getSessionsCompleted(userId),
    ]);

    return {
      totalQuestions,
      totalTimeSpent,
      totalTimeSpentFormatted: formatDuration(totalTimeSpent),
      accuracy: Math.round(accuracy * 10) / 10,
      currentStreak,
      sessionsCompleted,
    };
  },

  // ─────────────────────────────────────────────────────────────
  // Domain Progress
  // ─────────────────────────────────────────────────────────────

  /**
   * Get progress per study domain.
   */
  async getDomainProgress(userId: string) {
    const domains = await progressRepository.getDomainMetrics(userId);

    return domains.map((d) => ({
      id: d.id,
      name: d.name,
      color: d.color,
      icon: d.icon,
      questionsAnswered: d.questionsAnswered,
      correctAnswers: d.correctAnswers,
      accuracy: Math.round(d.accuracy * 10) / 10,
      timeSpent: d.timeSpent,
      timeSpentFormatted: formatDuration(d.timeSpent),
      masteryLevel: Math.round(d.masteryLevel * 10) / 10,
    }));
  },

  // ─────────────────────────────────────────────────────────────
  // Objective Progress
  // ─────────────────────────────────────────────────────────────

  /**
   * Get progress per learning objective.
   */
  async getObjectiveProgress(params: GetObjectiveProgressParams) {
    const objectives = await progressRepository.getObjectiveMetrics({
      userId: params.userId,
      domainId: params.domainId,
    });

    return objectives.map((o) => ({
      id: o.id,
      title: o.title,
      domainId: o.domainId,
      difficulty: o.difficulty,
      questionsAnswered: o.questionsAnswered,
      correctAnswers: o.correctAnswers,
      accuracy: Math.round(o.accuracy * 10) / 10,
      timeSpent: o.timeSpent,
      timeSpentFormatted: formatDuration(o.timeSpent),
      masteryLevel: Math.round(o.masteryLevel * 10) / 10,
    }));
  },

  // ─────────────────────────────────────────────────────────────
  // Streaks
  // ─────────────────────────────────────────────────────────────

  /**
   * Get user's streaks.
   */
  async getStreaks(userId: string) {
    // Get all streaks from DB
    const dbStreaks = await progressRepository.getUserStreaks(userId);

    // Also calculate current daily streak to ensure accuracy
    const calculatedCurrentStreak =
      await progressRepository.calculateCurrentStreak(userId);
    const calculatedBestStreak =
      await progressRepository.calculateBestStreak(userId);

    // Find or create daily study streak entry
    const dailyStreak = dbStreaks.find((s) => s.metric === "DAILY_STUDY");

    return {
      daily: {
        metric: "DAILY_STUDY",
        currentLength: dailyStreak?.currentLength ?? calculatedCurrentStreak,
        bestLength: Math.max(
          dailyStreak?.bestLength ?? 0,
          calculatedBestStreak
        ),
        isActive: (dailyStreak?.currentLength ?? calculatedCurrentStreak) > 0,
        startedAt: dailyStreak?.startedAt,
        lastUpdatedAt: dailyStreak?.lastUpdatedAt,
      },
      all: dbStreaks.map((s) => ({
        metric: s.metric,
        currentLength: s.currentLength,
        bestLength: s.bestLength,
        isActive: s.isActive,
        startedAt: s.startedAt,
        lastUpdatedAt: s.lastUpdatedAt,
        endedAt: s.endedAt,
      })),
    };
  },

  /**
   * Update streak (called after practice sessions).
   */
  async updateStreak(userId: string) {
    const currentStreak = await progressRepository.calculateCurrentStreak(userId);
    await progressRepository.upsertStreak(userId, "DAILY_STUDY", currentStreak);
    return currentStreak;
  },

  // ─────────────────────────────────────────────────────────────
  // Milestones
  // ─────────────────────────────────────────────────────────────

  /**
   * Get user's milestones.
   */
  async getMilestones(userId: string) {
    const milestones = await progressRepository.getMilestonesWithProgress(userId);

    return {
      achieved: milestones.filter((m) => m.achieved),
      available: milestones.filter((m) => !m.achieved),
      total: milestones.length,
      achievedCount: milestones.filter((m) => m.achieved).length,
    };
  },

  /**
   * Get only achieved milestones.
   */
  async getAchievedMilestones(userId: string) {
    return progressRepository.getAchievedMilestones(userId);
  },

  /**
   * Check and award milestones based on current progress.
   */
  async checkAndAwardMilestones(userId: string) {
    const overview = await this.getOverview(userId);
    const awarded: Array<{ name: string; achievedAt: Date }> = [];

    // Example milestone checks (can be expanded based on actual milestones in DB)
    // These would typically be driven by the criteria in the Milestone model

    // First question answered
    if (overview.totalQuestions >= 1) {
      const result = await this.tryAwardMilestone(userId, "first_question", {
        totalQuestions: overview.totalQuestions,
      });
      if (result) awarded.push(result);
    }

    // 100 questions milestone
    if (overview.totalQuestions >= 100) {
      const result = await this.tryAwardMilestone(userId, "questions_100", {
        totalQuestions: overview.totalQuestions,
      });
      if (result) awarded.push(result);
    }

    // First session completed
    if (overview.sessionsCompleted >= 1) {
      const result = await this.tryAwardMilestone(userId, "first_session", {
        sessionsCompleted: overview.sessionsCompleted,
      });
      if (result) awarded.push(result);
    }

    // 7-day streak
    if (overview.currentStreak >= 7) {
      const result = await this.tryAwardMilestone(userId, "streak_7", {
        streak: overview.currentStreak,
      });
      if (result) awarded.push(result);
    }

    return awarded;
  },

  /**
   * Try to award a milestone (no-op if already awarded).
   */
  async tryAwardMilestone(
    userId: string,
    milestoneName: string,
    metadata: Record<string, unknown>
  ) {
    // Find milestone by name
    const { db } = await import("../../core/db");
    const milestone = await db.milestone.findUnique({
      where: { name: milestoneName },
    });

    if (!milestone) return null;

    // Check if already awarded
    const existing = await db.userMilestone.findUnique({
      where: {
        userId_milestoneId: { userId, milestoneId: milestone.id },
      },
    });

    if (existing) return null;

    // Award the milestone
    await progressRepository.awardMilestone(userId, milestone.id, metadata);

    return {
      name: milestone.name,
      achievedAt: new Date(),
    };
  },

  // ─────────────────────────────────────────────────────────────
  // Activity Summary
  // ─────────────────────────────────────────────────────────────

  /**
   * Get activity summary for a date range.
   */
  async getActivitySummary(params: GetActivitySummaryParams) {
    const to = params.to ? new Date(params.to) : new Date();
    const from = params.from
      ? new Date(params.from)
      : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000); // Default 30 days

    return progressRepository.getActivitySummary(params.userId, from, to);
  },

  // ─────────────────────────────────────────────────────────────
  // Progress Entries
  // ─────────────────────────────────────────────────────────────

  /**
   * Get progress history for a metric.
   */
  async getProgressHistory(params: {
    userId: string;
    metric: string;
    domainId?: string;
    objectiveId?: string;
    from?: string;
    to?: string;
  }) {
    return progressRepository.findProgressEntries({
      userId: params.userId,
      metric: params.metric,
      domainId: params.domainId,
      objectiveId: params.objectiveId,
      from: params.from ? new Date(params.from) : undefined,
      to: params.to ? new Date(params.to) : undefined,
    });
  },

  /**
   * Record a progress entry.
   */
  async recordProgress(params: {
    userId: string;
    metric: string;
    value: number;
    domainId?: string;
    objectiveId?: string;
  }) {
    return progressRepository.createProgressEntry({
      userId: params.userId,
      metric: params.metric,
      value: params.value,
      domainId: params.domainId,
      objectiveId: params.objectiveId,
    });
  },
};

// Helper function to format duration in seconds to human-readable
function formatDuration(seconds: number): string {
  if (seconds < 60) {
    return `${seconds}s`;
  }

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  return `${minutes}m`;
}
