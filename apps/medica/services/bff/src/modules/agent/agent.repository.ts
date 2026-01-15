/**
 * Agent module repository.
 * Data access layer for conversations, messages, LLM calls, and recommendations.
 */
import type { Prisma } from "../../generated/client";
import { db } from "../../core/db";

interface FindConversationsParams {
  userId: string;
  status?: string;
  intent?: string;
  skip?: number;
  take?: number;
}

interface CreateConversationParams {
  userId: string;
  title: string;
  sessionId?: string;
  status: string;
  // v2 context fields
  intent?: string;
  mode?: string;
  topicId?: string;
  objectiveId?: string;
  studyPlanId?: string;
}

interface CreateMessageParams {
  conversationId: string;
  role: string;
  content: string;
  metadata?: Record<string, unknown>;
}

interface CreateLLMCallParams {
  userId: string;
  conversationId?: string;
  messageId?: string;
  modelName: string;
  promptType: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  toolInvocations?: unknown[];
}

interface FindLLMCallsParams {
  userId: string;
  conversationId?: string;
  from?: Date;
  to?: Date;
  skip?: number;
  take?: number;
}

interface CreateRecommendationParams {
  userId: string;
  conversationId?: string;
  type: string;
  payload: unknown;
  studyPlanId?: string;
  missionItemId?: string;
  topicId?: string;
  objectiveId?: string;
}

interface FindRecommendationsParams {
  userId: string;
  status?: string;
  type?: string;
  skip?: number;
  take?: number;
}

export const agentRepository = {
  // ─────────────────────────────────────────────────────────────
  // Conversations (TutorConversation)
  // ─────────────────────────────────────────────────────────────

  async findConversationById(id: string) {
    return db.tutorConversation.findUnique({
      where: { id },
      include: {
        messages: {
          orderBy: { createdAt: "asc" },
        },
        llmCalls: {
          orderBy: { createdAt: "desc" },
          take: 10,
        },
        recommendations: {
          orderBy: { createdAt: "desc" },
        },
      },
    });
  },

  async findManyConversations(params: FindConversationsParams) {
    const where: Prisma.TutorConversationWhereInput = {
      userId: params.userId,
    };

    if (params.status) {
      where.status = params.status;
    }
    if (params.intent) {
      where.intent = params.intent;
    }

    return db.tutorConversation.findMany({
      where,
      skip: params.skip,
      take: params.take,
      orderBy: { updatedAt: "desc" },
      include: {
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1, // Just get the latest message for preview
        },
        _count: {
          select: { messages: true, llmCalls: true },
        },
      },
    });
  },

  async countConversations(params: {
    userId: string;
    status?: string;
    intent?: string;
  }) {
    const where: Prisma.TutorConversationWhereInput = {
      userId: params.userId,
    };

    if (params.status) {
      where.status = params.status;
    }
    if (params.intent) {
      where.intent = params.intent;
    }

    return db.tutorConversation.count({ where });
  },

  async createConversation(params: CreateConversationParams) {
    return db.tutorConversation.create({
      data: {
        userId: params.userId,
        title: params.title,
        sessionId: params.sessionId,
        status: params.status,
        // v2 context fields
        intent: params.intent,
        mode: params.mode,
        topicId: params.topicId,
        objectiveId: params.objectiveId,
        studyPlanId: params.studyPlanId,
      },
      include: {
        messages: true,
      },
    });
  },

  async updateConversation(
    id: string,
    data: Prisma.TutorConversationUpdateInput
  ) {
    return db.tutorConversation.update({
      where: { id },
      data,
      include: {
        messages: {
          orderBy: { createdAt: "asc" },
        },
      },
    });
  },

  // ─────────────────────────────────────────────────────────────
  // Messages (TutorMessage)
  // ─────────────────────────────────────────────────────────────

  async findConversationMessages(conversationId: string) {
    return db.tutorMessage.findMany({
      where: { conversationId },
      orderBy: { createdAt: "asc" },
      include: {
        llmCalls: {
          select: {
            id: true,
            modelName: true,
            inputTokens: true,
            outputTokens: true,
            latencyMs: true,
          },
        },
      },
    });
  },

  async createMessage(params: CreateMessageParams) {
    return db.tutorMessage.create({
      data: {
        conversationId: params.conversationId,
        role: params.role,
        content: params.content,
        metadata: params.metadata as Prisma.InputJsonValue | undefined,
      },
    });
  },

  async findMessageById(id: string) {
    return db.tutorMessage.findUnique({
      where: { id },
      include: {
        llmCalls: true,
      },
    });
  },

  // ─────────────────────────────────────────────────────────────
  // LLM Calls (v2)
  // ─────────────────────────────────────────────────────────────

  async createLLMCall(params: CreateLLMCallParams) {
    const totalTokens = params.inputTokens + params.outputTokens;

    return db.lLMCall.create({
      data: {
        userId: params.userId,
        conversationId: params.conversationId,
        messageId: params.messageId,
        modelName: params.modelName,
        promptType: params.promptType,
        inputTokens: params.inputTokens,
        outputTokens: params.outputTokens,
        totalTokens,
        latencyMs: params.latencyMs,
        toolInvocations: (params.toolInvocations ?? []) as Prisma.InputJsonValue,
      },
    });
  },

  async findLLMCallById(id: string) {
    return db.lLMCall.findUnique({
      where: { id },
      include: {
        conversation: {
          select: { id: true, title: true },
        },
        message: {
          select: { id: true, role: true },
        },
      },
    });
  },

  async findUserLLMCalls(params: FindLLMCallsParams) {
    const where: Prisma.LLMCallWhereInput = {
      userId: params.userId,
    };

    if (params.conversationId) {
      where.conversationId = params.conversationId;
    }
    if (params.from || params.to) {
      where.createdAt = {};
      if (params.from) {
        where.createdAt.gte = params.from;
      }
      if (params.to) {
        where.createdAt.lte = params.to;
      }
    }

    return db.lLMCall.findMany({
      where,
      skip: params.skip,
      take: params.take,
      orderBy: { createdAt: "desc" },
      include: {
        conversation: {
          select: { id: true, title: true },
        },
      },
    });
  },

  async countUserLLMCalls(params: { userId: string; from?: Date; to?: Date }) {
    const where: Prisma.LLMCallWhereInput = {
      userId: params.userId,
    };

    if (params.from || params.to) {
      where.createdAt = {};
      if (params.from) {
        where.createdAt.gte = params.from;
      }
      if (params.to) {
        where.createdAt.lte = params.to;
      }
    }

    return db.lLMCall.count({ where });
  },

  async getLLMCallStats(userId: string, from?: Date, to?: Date) {
    const where: Prisma.LLMCallWhereInput = { userId };
    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = from;
      if (to) where.createdAt.lte = to;
    }

    const stats = await db.lLMCall.aggregate({
      where,
      _count: { id: true },
      _sum: {
        inputTokens: true,
        outputTokens: true,
        totalTokens: true,
        latencyMs: true,
      },
      _avg: {
        latencyMs: true,
      },
    });

    return {
      totalCalls: stats._count.id,
      totalInputTokens: stats._sum.inputTokens ?? 0,
      totalOutputTokens: stats._sum.outputTokens ?? 0,
      totalTokens: stats._sum.totalTokens ?? 0,
      totalLatencyMs: stats._sum.latencyMs ?? 0,
      averageLatencyMs: Math.round(stats._avg.latencyMs ?? 0),
    };
  },

  // ─────────────────────────────────────────────────────────────
  // AI Recommendations (v2)
  // ─────────────────────────────────────────────────────────────

  async findRecommendationById(id: string) {
    return db.aIRecommendation.findUnique({
      where: { id },
      include: {
        conversation: {
          select: { id: true, title: true },
        },
      },
    });
  },

  async findUserRecommendations(params: FindRecommendationsParams) {
    const where: Prisma.AIRecommendationWhereInput = {
      userId: params.userId,
    };

    if (params.status) {
      where.status = params.status;
    }
    if (params.type) {
      where.type = params.type;
    }

    return db.aIRecommendation.findMany({
      where,
      skip: params.skip,
      take: params.take,
      orderBy: { createdAt: "desc" },
      include: {
        conversation: {
          select: { id: true, title: true },
        },
      },
    });
  },

  async countUserRecommendations(params: { userId: string; status?: string }) {
    const where: Prisma.AIRecommendationWhereInput = {
      userId: params.userId,
    };

    if (params.status) {
      where.status = params.status;
    }

    return db.aIRecommendation.count({ where });
  },

  async createRecommendation(params: CreateRecommendationParams) {
    return db.aIRecommendation.create({
      data: {
        userId: params.userId,
        conversationId: params.conversationId,
        type: params.type,
        payload: params.payload as Prisma.JsonObject,
        status: "PENDING",
        studyPlanId: params.studyPlanId,
        missionItemId: params.missionItemId,
        topicId: params.topicId,
        objectiveId: params.objectiveId,
      },
      include: {
        conversation: {
          select: { id: true, title: true },
        },
      },
    });
  },

  async updateRecommendation(
    id: string,
    data: { status: string; resolvedAt?: Date }
  ) {
    return db.aIRecommendation.update({
      where: { id },
      data: {
        status: data.status,
        resolvedAt: data.resolvedAt,
      },
      include: {
        conversation: {
          select: { id: true, title: true },
        },
      },
    });
  },

  async getPendingRecommendations(userId: string, limit: number = 10) {
    return db.aIRecommendation.findMany({
      where: {
        userId,
        status: "PENDING",
      },
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        conversation: {
          select: { id: true, title: true },
        },
      },
    });
  },

  async expireOldRecommendations(userId: string, olderThan: Date) {
    return db.aIRecommendation.updateMany({
      where: {
        userId,
        status: "PENDING",
        createdAt: { lt: olderThan },
      },
      data: {
        status: "EXPIRED",
        resolvedAt: new Date(),
      },
    });
  },
};
