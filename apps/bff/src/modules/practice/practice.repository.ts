/**
 * Practice module repository.
 * Data access layer for practice sessions, answers, and events.
 */
import type { Prisma } from "../../generated/client";
import { db } from "../../core/db";

interface FindSessionsParams {
  userId: string;
  status?: string;
  missionId?: string;
  skip?: number;
  take?: number;
}

interface CreateSessionParams {
  userId: string;
  studyPlanId?: string;
  missionItemId?: string;
  scheduledBlockId?: string;
  startTime: Date;
  status: string;
}

interface CreateAnswerParams {
  sessionId: string;
  questionId: string;
  userAnswer: string;
  isCorrect: boolean;
  timeSpent: number;
  hintsUsed: number;
}

// Event types for the practice module
export type PracticeEventType =
  | "SESSION_STARTED"
  | "SESSION_COMPLETED"
  | "SESSION_ABANDONED"
  | "QUESTION_ANSWERED"
  | "HINT_USED"
  | "OBJECTIVE_MASTERED";

interface CreateEventParams {
  userId: string;
  type: PracticeEventType;
  occurredAt: Date;
  practiceSessionId?: string;
  studyPlanId?: string;
  missionItemId?: string;
  questionId?: string;
  conversationId?: string;
  metadata?: Record<string, unknown>;
}

interface FindEventsParams {
  userId: string;
  type?: string;
  from?: Date;
  to?: Date;
  practiceSessionId?: string;
  skip?: number;
  take?: number;
}

export const practiceRepository = {
  // ─────────────────────────────────────────────────────────────
  // Practice Sessions
  // ─────────────────────────────────────────────────────────────

  async findSessionById(id: string) {
    return db.practiceSession.findUnique({
      where: { id },
      include: {
        answers: {
          include: { question: true },
          orderBy: { createdAt: "asc" },
        },
        studyPlan: {
          select: { id: true, title: true },
        },
        missionItem: {
          select: { id: true, title: true, type: true },
        },
        scheduledBlock: {
          select: { id: true, title: true },
        },
      },
    });
  },

  async findManySessions(params: FindSessionsParams) {
    const where: Prisma.PracticeSessionWhereInput = {
      userId: params.userId,
    };

    if (params.status) {
      where.status = params.status;
    }
    if (params.missionId) {
      where.studyPlanId = params.missionId;
    }

    return db.practiceSession.findMany({
      where,
      skip: params.skip,
      take: params.take,
      orderBy: { createdAt: "desc" },
      include: {
        studyPlan: {
          select: { id: true, title: true },
        },
        _count: {
          select: { answers: true },
        },
      },
    });
  },

  async countSessions(params: {
    userId: string;
    status?: string;
    missionId?: string;
  }) {
    const where: Prisma.PracticeSessionWhereInput = {
      userId: params.userId,
    };

    if (params.status) {
      where.status = params.status;
    }
    if (params.missionId) {
      where.studyPlanId = params.missionId;
    }

    return db.practiceSession.count({ where });
  },

  async createSession(params: CreateSessionParams) {
    return db.practiceSession.create({
      data: {
        userId: params.userId,
        studyPlanId: params.studyPlanId,
        missionItemId: params.missionItemId,
        scheduledBlockId: params.scheduledBlockId,
        startTime: params.startTime,
        status: params.status,
      },
      include: {
        studyPlan: {
          select: { id: true, title: true },
        },
      },
    });
  },

  async updateSession(id: string, data: Prisma.PracticeSessionUpdateInput) {
    return db.practiceSession.update({
      where: { id },
      data,
      include: {
        studyPlan: {
          select: { id: true, title: true },
        },
        _count: {
          select: { answers: true },
        },
      },
    });
  },

  // ─────────────────────────────────────────────────────────────
  // Answers
  // ─────────────────────────────────────────────────────────────

  async findSessionAnswers(sessionId: string) {
    return db.answer.findMany({
      where: { sessionId },
      include: {
        question: {
          include: {
            objective: {
              select: { id: true, title: true, domainId: true },
            },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });
  },

  async createAnswer(params: CreateAnswerParams) {
    return db.answer.create({
      data: {
        sessionId: params.sessionId,
        questionId: params.questionId,
        userAnswer: params.userAnswer,
        isCorrect: params.isCorrect,
        timeSpent: params.timeSpent,
        hintsUsed: params.hintsUsed,
      },
      include: {
        question: {
          include: {
            objective: {
              select: { id: true, title: true, domainId: true },
            },
          },
        },
      },
    });
  },

  async countSessionAnswers(sessionId: string) {
    return db.answer.count({ where: { sessionId } });
  },

  async getSessionStats(sessionId: string) {
    const answers = await db.answer.findMany({
      where: { sessionId },
      select: {
        isCorrect: true,
        timeSpent: true,
        hintsUsed: true,
      },
    });

    const total = answers.length;
    const correct = answers.filter((a) => a.isCorrect).length;
    const totalTime = answers.reduce((sum, a) => sum + a.timeSpent, 0);
    const totalHints = answers.reduce((sum, a) => sum + a.hintsUsed, 0);

    return {
      total,
      correct,
      accuracy: total > 0 ? (correct / total) * 100 : 0,
      totalTime,
      totalHints,
      averageTime: total > 0 ? totalTime / total : 0,
    };
  },

  // ─────────────────────────────────────────────────────────────
  // Questions (for correctness checking)
  // ─────────────────────────────────────────────────────────────

  async findQuestionById(id: string) {
    return db.question.findUnique({
      where: { id },
      include: {
        objective: {
          select: { id: true, title: true, domainId: true },
        },
      },
    });
  },

  // ─────────────────────────────────────────────────────────────
  // Events (v2)
  // ─────────────────────────────────────────────────────────────

  async createEvent(params: CreateEventParams) {
    return db.event.create({
      data: {
        userId: params.userId,
        type: params.type,
        occurredAt: params.occurredAt,
        practiceSessionId: params.practiceSessionId,
        studyPlanId: params.studyPlanId,
        missionItemId: params.missionItemId,
        questionId: params.questionId,
        conversationId: params.conversationId,
        metadata: (params.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });
  },

  async findUserEvents(params: FindEventsParams) {
    const where: Prisma.EventWhereInput = {
      userId: params.userId,
    };

    if (params.type) {
      where.type = params.type;
    }
    if (params.practiceSessionId) {
      where.practiceSessionId = params.practiceSessionId;
    }
    if (params.from || params.to) {
      where.occurredAt = {};
      if (params.from) {
        where.occurredAt.gte = params.from;
      }
      if (params.to) {
        where.occurredAt.lte = params.to;
      }
    }

    return db.event.findMany({
      where,
      skip: params.skip,
      take: params.take,
      orderBy: { occurredAt: "desc" },
    });
  },

  async countUserEvents(params: {
    userId: string;
    type?: string;
    from?: Date;
    to?: Date;
  }) {
    const where: Prisma.EventWhereInput = {
      userId: params.userId,
    };

    if (params.type) {
      where.type = params.type;
    }
    if (params.from || params.to) {
      where.occurredAt = {};
      if (params.from) {
        where.occurredAt.gte = params.from;
      }
      if (params.to) {
        where.occurredAt.lte = params.to;
      }
    }

    return db.event.count({ where });
  },

  async getRecentEvents(userId: string, limit: number = 20) {
    return db.event.findMany({
      where: { userId },
      orderBy: { occurredAt: "desc" },
      take: limit,
      include: {
        practiceSession: {
          select: { id: true, score: true, status: true },
        },
        question: {
          select: { id: true, type: true },
        },
      },
    });
  },

  async getEventsBySession(sessionId: string) {
    return db.event.findMany({
      where: { practiceSessionId: sessionId },
      orderBy: { occurredAt: "asc" },
    });
  },

  // Get events for streak calculation
  async getDailyActivityEvents(userId: string, days: number = 30) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    startDate.setHours(0, 0, 0, 0);

    return db.event.findMany({
      where: {
        userId,
        type: { in: ["SESSION_COMPLETED", "QUESTION_ANSWERED"] },
        occurredAt: { gte: startDate },
      },
      select: {
        occurredAt: true,
        type: true,
      },
      orderBy: { occurredAt: "asc" },
    });
  },
};
