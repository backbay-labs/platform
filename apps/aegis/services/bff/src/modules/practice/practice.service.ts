/**
 * Practice module service.
 * Business logic for practice sessions, answers, and events.
 */
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../../core/errors";
import { logger } from "../../core/logger";
import type { PaginationParams } from "../../core/types";
import { practiceRepository } from "./practice.repository";

interface ListSessionsParams extends PaginationParams {
  userId: string;
  status?: string;
  missionId?: string;
}

interface StartSessionParams {
  userId: string;
  missionId?: string;
  missionItemId?: string;
  scheduledBlockId?: string;
  objectiveIds?: string[];
}

interface SubmitAnswerParams {
  sessionId: string;
  userId: string;
  questionId: string;
  userAnswer: string;
  timeSpent: number;
  hintsUsed?: number;
}

interface ListEventsParams extends PaginationParams {
  userId: string;
  type?: string;
  from?: string;
  to?: string;
}

export const practiceService = {
  // ─────────────────────────────────────────────────────────────
  // Practice Sessions
  // ─────────────────────────────────────────────────────────────

  /**
   * List practice sessions for a user.
   */
  async listSessions(params: ListSessionsParams) {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const skip = (page - 1) * pageSize;

    const [data, total] = await Promise.all([
      practiceRepository.findManySessions({
        userId: params.userId,
        status: params.status,
        missionId: params.missionId,
        skip,
        take: pageSize,
      }),
      practiceRepository.countSessions({
        userId: params.userId,
        status: params.status,
        missionId: params.missionId,
      }),
    ]);

    return { data, total };
  },

  /**
   * Get a single session by ID.
   */
  async getSession(id: string, userId: string) {
    const session = await practiceRepository.findSessionById(id);
    if (!session) {
      throw new NotFoundError("Session", id);
    }
    if (session.userId !== userId) {
      throw new ForbiddenError("You do not have access to this session");
    }
    return session;
  },

  /**
   * Start a new practice session.
   */
  async startSession(params: StartSessionParams) {
    const now = new Date();

    const session = await practiceRepository.createSession({
      userId: params.userId,
      studyPlanId: params.missionId,
      missionItemId: params.missionItemId,
      scheduledBlockId: params.scheduledBlockId,
      startTime: now,
      status: "in_progress",
    });

    // Emit SESSION_STARTED event
    await practiceRepository.createEvent({
      userId: params.userId,
      type: "SESSION_STARTED",
      occurredAt: now,
      practiceSessionId: session.id,
      studyPlanId: params.missionId,
      missionItemId: params.missionItemId,
      metadata: {
        scheduledBlockId: params.scheduledBlockId,
        objectiveIds: params.objectiveIds,
      },
    });

    logger.info("Practice session started", {
      sessionId: session.id,
      userId: params.userId,
      missionId: params.missionId,
    });

    return session;
  },

  /**
   * Complete a practice session.
   */
  async completeSession(id: string, userId: string) {
    const session = await practiceRepository.findSessionById(id);
    if (!session) {
      throw new NotFoundError("Session", id);
    }
    if (session.userId !== userId) {
      throw new ForbiddenError("You do not have access to this session");
    }
    if (session.status !== "in_progress") {
      throw new ConflictError("Session is not in progress");
    }

    const endTime = new Date();
    const duration = Math.round(
      (endTime.getTime() - session.startTime.getTime()) / 1000
    );

    // Calculate score from answers
    const stats = await practiceRepository.getSessionStats(id);

    const updated = await practiceRepository.updateSession(id, {
      status: "completed",
      endTime,
      duration,
      score: stats.accuracy,
    });

    // Emit SESSION_COMPLETED event
    await practiceRepository.createEvent({
      userId,
      type: "SESSION_COMPLETED",
      occurredAt: endTime,
      practiceSessionId: id,
      studyPlanId: session.studyPlanId ?? undefined,
      missionItemId: session.missionItemId ?? undefined,
      metadata: {
        duration,
        score: stats.accuracy,
        totalQuestions: stats.total,
        correctAnswers: stats.correct,
        totalTime: stats.totalTime,
        averageTime: stats.averageTime,
      },
    });

    logger.info("Practice session completed", {
      sessionId: id,
      userId,
      duration,
      score: stats.accuracy,
      questions: stats.total,
    });

    return updated;
  },

  /**
   * Abandon a practice session.
   */
  async abandonSession(id: string, userId: string) {
    const session = await practiceRepository.findSessionById(id);
    if (!session) {
      throw new NotFoundError("Session", id);
    }
    if (session.userId !== userId) {
      throw new ForbiddenError("You do not have access to this session");
    }
    if (session.status !== "in_progress") {
      throw new ConflictError("Session is not in progress");
    }

    const endTime = new Date();
    const duration = Math.round(
      (endTime.getTime() - session.startTime.getTime()) / 1000
    );

    // Get stats for the partial session
    const stats = await practiceRepository.getSessionStats(id);

    const updated = await practiceRepository.updateSession(id, {
      status: "abandoned",
      endTime,
      duration,
      score: stats.accuracy,
    });

    // Emit SESSION_ABANDONED event
    await practiceRepository.createEvent({
      userId,
      type: "SESSION_ABANDONED",
      occurredAt: endTime,
      practiceSessionId: id,
      studyPlanId: session.studyPlanId ?? undefined,
      missionItemId: session.missionItemId ?? undefined,
      metadata: {
        duration,
        questionsAnswered: stats.total,
        partialScore: stats.accuracy,
      },
    });

    logger.info("Practice session abandoned", {
      sessionId: id,
      userId,
      duration,
      questionsAnswered: stats.total,
    });

    return updated;
  },

  // ─────────────────────────────────────────────────────────────
  // Answers
  // ─────────────────────────────────────────────────────────────

  /**
   * Submit an answer to a question.
   */
  async submitAnswer(params: SubmitAnswerParams) {
    const session = await practiceRepository.findSessionById(params.sessionId);
    if (!session) {
      throw new NotFoundError("Session", params.sessionId);
    }
    if (session.userId !== params.userId) {
      throw new ForbiddenError("You do not have access to this session");
    }
    if (session.status !== "in_progress") {
      throw new ConflictError("Session is not in progress");
    }

    // Get the question to check correctness
    const question = await practiceRepository.findQuestionById(
      params.questionId
    );
    if (!question) {
      throw new NotFoundError("Question", params.questionId);
    }

    const isCorrect = question.correctAnswer === params.userAnswer;
    const now = new Date();

    const answer = await practiceRepository.createAnswer({
      sessionId: params.sessionId,
      questionId: params.questionId,
      userAnswer: params.userAnswer,
      isCorrect,
      timeSpent: params.timeSpent,
      hintsUsed: params.hintsUsed ?? 0,
    });

    // Emit QUESTION_ANSWERED event
    await practiceRepository.createEvent({
      userId: params.userId,
      type: "QUESTION_ANSWERED",
      occurredAt: now,
      practiceSessionId: params.sessionId,
      questionId: params.questionId,
      studyPlanId: session.studyPlanId ?? undefined,
      missionItemId: session.missionItemId ?? undefined,
      metadata: {
        isCorrect,
        timeSpent: params.timeSpent,
        hintsUsed: params.hintsUsed ?? 0,
        objectiveId: question.objective?.id,
        domainId: question.objective?.domainId,
      },
    });

    // Emit HINT_USED event if hints were used
    if (params.hintsUsed && params.hintsUsed > 0) {
      await practiceRepository.createEvent({
        userId: params.userId,
        type: "HINT_USED",
        occurredAt: now,
        practiceSessionId: params.sessionId,
        questionId: params.questionId,
        metadata: {
          hintsUsed: params.hintsUsed,
        },
      });
    }

    return answer;
  },

  /**
   * Get all answers for a session.
   */
  async getSessionAnswers(sessionId: string, userId: string) {
    const session = await practiceRepository.findSessionById(sessionId);
    if (!session) {
      throw new NotFoundError("Session", sessionId);
    }
    if (session.userId !== userId) {
      throw new ForbiddenError("You do not have access to this session");
    }

    return practiceRepository.findSessionAnswers(sessionId);
  },

  /**
   * Get session statistics.
   */
  async getSessionStats(sessionId: string, userId: string) {
    const session = await practiceRepository.findSessionById(sessionId);
    if (!session) {
      throw new NotFoundError("Session", sessionId);
    }
    if (session.userId !== userId) {
      throw new ForbiddenError("You do not have access to this session");
    }

    return practiceRepository.getSessionStats(sessionId);
  },

  // ─────────────────────────────────────────────────────────────
  // Events
  // ─────────────────────────────────────────────────────────────

  /**
   * List events for a user.
   */
  async listEvents(params: ListEventsParams) {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 50;
    const skip = (page - 1) * pageSize;

    const [data, total] = await Promise.all([
      practiceRepository.findUserEvents({
        userId: params.userId,
        type: params.type,
        from: params.from ? new Date(params.from) : undefined,
        to: params.to ? new Date(params.to) : undefined,
        skip,
        take: pageSize,
      }),
      practiceRepository.countUserEvents({
        userId: params.userId,
        type: params.type,
        from: params.from ? new Date(params.from) : undefined,
        to: params.to ? new Date(params.to) : undefined,
      }),
    ]);

    return { data, total };
  },

  /**
   * Get recent activity events for a user.
   */
  async getRecentActivity(userId: string, limit?: number) {
    return practiceRepository.getRecentEvents(userId, limit ?? 20);
  },

  /**
   * Get events for a specific session.
   */
  async getSessionEvents(sessionId: string, userId: string) {
    const session = await practiceRepository.findSessionById(sessionId);
    if (!session) {
      throw new NotFoundError("Session", sessionId);
    }
    if (session.userId !== userId) {
      throw new ForbiddenError("You do not have access to this session");
    }

    return practiceRepository.getEventsBySession(sessionId);
  },
};
