/**
 * Agent module service.
 * Business logic for AI conversations, messages, LLM calls, and recommendations.
 */
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../../core/errors";
import { logger } from "../../core/logger";
import type { PaginationParams } from "../../core/types";
import { agentRepository } from "./agent.repository";

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

interface ListConversationsParams extends PaginationParams {
  userId: string;
  status?: string;
  intent?: string;
}

interface StartConversationParams {
  userId: string;
  intent?: string;
  mode?: string;
  title?: string;
  missionId?: string;
  topicId?: string;
  objectiveId?: string;
  sessionId?: string;
}

interface UpdateConversationParams {
  title?: string;
  status?: string;
  intent?: string;
  mode?: string;
}

interface SendMessageParams {
  conversationId: string;
  userId: string;
  content: string;
}

interface ListRecommendationsParams {
  userId: string;
  status?: string;
  type?: string;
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

// Recommendation types
type RecommendationType =
  | "ADD_MISSION"
  | "ADD_MISSION_ITEM"
  | "SCHEDULE_BLOCK"
  | "ADJUST_DIFFICULTY"
  | "REVIEW_TOPIC";

// ─────────────────────────────────────────────────────────────
// Service
// ─────────────────────────────────────────────────────────────

export const agentService = {
  // ─────────────────────────────────────────────────────────────
  // Conversations
  // ─────────────────────────────────────────────────────────────

  /**
   * List conversations for a user.
   */
  async listConversations(params: ListConversationsParams) {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const skip = (page - 1) * pageSize;

    const [data, total] = await Promise.all([
      agentRepository.findManyConversations({
        userId: params.userId,
        status: params.status,
        intent: params.intent,
        skip,
        take: pageSize,
      }),
      agentRepository.countConversations({
        userId: params.userId,
        status: params.status,
        intent: params.intent,
      }),
    ]);

    return { data, total };
  },

  /**
   * Get a single conversation by ID.
   */
  async getConversation(id: string, userId: string) {
    const conversation = await agentRepository.findConversationById(id);
    if (!conversation) {
      throw new NotFoundError("Conversation", id);
    }
    if (conversation.userId !== userId) {
      throw new ForbiddenError("You do not have access to this conversation");
    }
    return conversation;
  },

  /**
   * Start a new conversation with v2 context.
   */
  async startConversation(params: StartConversationParams) {
    const conversation = await agentRepository.createConversation({
      userId: params.userId,
      title: params.title || generateConversationTitle(params.intent),
      sessionId: params.sessionId,
      status: "active",
      // v2 context fields
      intent: params.intent,
      mode: params.mode,
      topicId: params.topicId,
      objectiveId: params.objectiveId,
      studyPlanId: params.missionId,
    });

    logger.info("Agent conversation started", {
      conversationId: conversation.id,
      userId: params.userId,
      intent: params.intent,
      mode: params.mode,
    });

    return conversation;
  },

  /**
   * Update a conversation.
   */
  async updateConversation(
    id: string,
    userId: string,
    params: UpdateConversationParams
  ) {
    const conversation = await agentRepository.findConversationById(id);
    if (!conversation) {
      throw new NotFoundError("Conversation", id);
    }
    if (conversation.userId !== userId) {
      throw new ForbiddenError("You do not have access to this conversation");
    }

    return agentRepository.updateConversation(id, {
      title: params.title,
      status: params.status,
      intent: params.intent,
      mode: params.mode,
    });
  },

  // ─────────────────────────────────────────────────────────────
  // Messages
  // ─────────────────────────────────────────────────────────────

  /**
   * Get messages for a conversation.
   */
  async getMessages(conversationId: string, userId: string) {
    const conversation =
      await agentRepository.findConversationById(conversationId);
    if (!conversation) {
      throw new NotFoundError("Conversation", conversationId);
    }
    if (conversation.userId !== userId) {
      throw new ForbiddenError("You do not have access to this conversation");
    }

    return agentRepository.findConversationMessages(conversationId);
  },

  /**
   * Send a message and get AI response.
   * Records LLM call metrics.
   */
  async sendMessage(params: SendMessageParams) {
    const conversation = await agentRepository.findConversationById(
      params.conversationId
    );
    if (!conversation) {
      throw new NotFoundError("Conversation", params.conversationId);
    }
    if (conversation.userId !== params.userId) {
      throw new ForbiddenError("You do not have access to this conversation");
    }

    const startTime = Date.now();

    // Store user message
    const userMessage = await agentRepository.createMessage({
      conversationId: params.conversationId,
      role: "user",
      content: params.content,
    });

    // TODO: Replace with actual LLM client integration
    // For now, generate a placeholder response with realistic latency simulation
    const { response, tokenUsage } = await generateAgentResponse(
      params.content,
      conversation
    );

    const latencyMs = Date.now() - startTime;

    // Store assistant message
    const assistantMessage = await agentRepository.createMessage({
      conversationId: params.conversationId,
      role: "assistant",
      content: response,
      metadata: {
        model: "placeholder-model",
        tokens: tokenUsage,
        latencyMs,
      },
    });

    // Record LLM call for tracking
    const llmCall = await agentRepository.createLLMCall({
      userId: params.userId,
      conversationId: params.conversationId,
      messageId: assistantMessage.id,
      modelName: "placeholder-model",
      promptType: conversation.intent || "GENERAL",
      inputTokens: tokenUsage.input,
      outputTokens: tokenUsage.output,
      latencyMs,
      toolInvocations: [],
    });

    logger.info("Agent message sent", {
      conversationId: params.conversationId,
      userId: params.userId,
      llmCallId: llmCall.id,
      latencyMs,
      tokens: tokenUsage.input + tokenUsage.output,
    });

    return {
      userMessage,
      assistantMessage,
      llmCall: {
        id: llmCall.id,
        modelName: llmCall.modelName,
        inputTokens: llmCall.inputTokens,
        outputTokens: llmCall.outputTokens,
        latencyMs: llmCall.latencyMs,
      },
    };
  },

  // ─────────────────────────────────────────────────────────────
  // LLM Calls
  // ─────────────────────────────────────────────────────────────

  /**
   * Get LLM call history for a user.
   */
  async getLLMCalls(params: {
    userId: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
  }) {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const skip = (page - 1) * pageSize;

    const [data, total] = await Promise.all([
      agentRepository.findUserLLMCalls({
        userId: params.userId,
        from: params.from ? new Date(params.from) : undefined,
        to: params.to ? new Date(params.to) : undefined,
        skip,
        take: pageSize,
      }),
      agentRepository.countUserLLMCalls({
        userId: params.userId,
        from: params.from ? new Date(params.from) : undefined,
        to: params.to ? new Date(params.to) : undefined,
      }),
    ]);

    return { data, total };
  },

  /**
   * Get LLM usage statistics for a user.
   */
  async getLLMStats(userId: string, from?: string, to?: string) {
    return agentRepository.getLLMCallStats(
      userId,
      from ? new Date(from) : undefined,
      to ? new Date(to) : undefined
    );
  },

  // ─────────────────────────────────────────────────────────────
  // Recommendations
  // ─────────────────────────────────────────────────────────────

  /**
   * List AI recommendations for a user.
   */
  async listRecommendations(params: ListRecommendationsParams) {
    return agentRepository.findUserRecommendations({
      userId: params.userId,
      status: params.status,
      type: params.type,
    });
  },

  /**
   * Get pending recommendations for a user.
   */
  async getPendingRecommendations(userId: string) {
    return agentRepository.getPendingRecommendations(userId);
  },

  /**
   * Create a new AI recommendation.
   */
  async createRecommendation(params: CreateRecommendationParams) {
    const recommendation = await agentRepository.createRecommendation({
      userId: params.userId,
      conversationId: params.conversationId,
      type: params.type,
      payload: params.payload,
      studyPlanId: params.studyPlanId,
      missionItemId: params.missionItemId,
      topicId: params.topicId,
      objectiveId: params.objectiveId,
    });

    logger.info("AI recommendation created", {
      recommendationId: recommendation.id,
      userId: params.userId,
      type: params.type,
    });

    return recommendation;
  },

  /**
   * Accept an AI recommendation and apply it.
   */
  async acceptRecommendation(id: string, userId: string) {
    const recommendation = await agentRepository.findRecommendationById(id);
    if (!recommendation) {
      throw new NotFoundError("Recommendation", id);
    }
    if (recommendation.userId !== userId) {
      throw new ForbiddenError("You do not have access to this recommendation");
    }
    if (recommendation.status !== "PENDING") {
      throw new ConflictError(
        `Recommendation is already ${recommendation.status.toLowerCase()}`
      );
    }

    // Apply the recommendation based on type
    const result = await applyRecommendation(recommendation);

    // Update recommendation status
    const updated = await agentRepository.updateRecommendation(id, {
      status: "ACCEPTED",
      resolvedAt: new Date(),
    });

    logger.info("AI recommendation accepted", {
      recommendationId: id,
      userId,
      type: recommendation.type,
      appliedResult: result,
    });

    return {
      recommendation: updated,
      applied: result,
    };
  },

  /**
   * Reject an AI recommendation.
   */
  async rejectRecommendation(id: string, userId: string) {
    const recommendation = await agentRepository.findRecommendationById(id);
    if (!recommendation) {
      throw new NotFoundError("Recommendation", id);
    }
    if (recommendation.userId !== userId) {
      throw new ForbiddenError("You do not have access to this recommendation");
    }
    if (recommendation.status !== "PENDING") {
      throw new ConflictError(
        `Recommendation is already ${recommendation.status.toLowerCase()}`
      );
    }

    const updated = await agentRepository.updateRecommendation(id, {
      status: "REJECTED",
      resolvedAt: new Date(),
    });

    logger.info("AI recommendation rejected", {
      recommendationId: id,
      userId,
      type: recommendation.type,
    });

    return { recommendation: updated };
  },

  /**
   * Expire old pending recommendations.
   */
  async expireOldRecommendations(userId: string, daysOld: number = 7) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);

    const result = await agentRepository.expireOldRecommendations(
      userId,
      cutoffDate
    );

    if (result.count > 0) {
      logger.info("Expired old recommendations", {
        userId,
        expiredCount: result.count,
        cutoffDate,
      });
    }

    return { expiredCount: result.count };
  },
};

// ─────────────────────────────────────────────────────────────
// Helper Functions
// ─────────────────────────────────────────────────────────────

/**
 * Generate a conversation title based on intent.
 */
function generateConversationTitle(intent?: string): string {
  const titles: Record<string, string> = {
    EXPLAIN_CONCEPT: "Concept explanation",
    GENERATE_QUIZ: "Quiz generation",
    REVIEW_SESSION: "Session review",
    PLAN_WEEK: "Weekly planning",
    GENERAL: "New conversation",
  };
  return titles[intent ?? "GENERAL"] || "New conversation";
}

/**
 * Generate an AI agent response.
 * TODO: Replace with actual LLM client integration (OpenAI, Anthropic, etc.)
 */
async function generateAgentResponse(
  userMessage: string,
  conversation: { intent?: string | null; mode?: string | null }
): Promise<{
  response: string;
  tokenUsage: { input: number; output: number };
}> {
  // Simulate realistic response latency
  await new Promise((resolve) =>
    setTimeout(resolve, Math.random() * 200 + 100)
  );

  // Generate contextual placeholder response based on intent
  let response: string;
  const intent = conversation.intent || "GENERAL";

  switch (intent) {
    case "EXPLAIN_CONCEPT":
      response = `I'd be happy to explain that concept. Based on your question about "${userMessage.substring(0, 50)}...", here's what you need to know:\n\n[This is a placeholder response. In production, this would be generated by an LLM with access to medical knowledge and your learning context.]\n\nWould you like me to elaborate on any specific aspect?`;
      break;
    case "GENERATE_QUIZ":
      response = `Great! I'll create some practice questions for you based on "${userMessage.substring(0, 30)}...".\n\n[This is a placeholder. In production, I would generate contextual quiz questions based on your learning objectives and progress.]\n\nReady to start practicing?`;
      break;
    case "REVIEW_SESSION":
      response = `Let me review your session with you.\n\n[This is a placeholder. In production, I would analyze your practice session performance and provide specific feedback.]\n\nWhat aspects would you like to focus on improving?`;
      break;
    case "PLAN_WEEK":
      response = `I'll help you plan your study schedule.\n\n[This is a placeholder. In production, I would analyze your goals, progress, and available time to create a personalized study plan.]\n\nHow much time do you have available this week?`;
      break;
    default:
      response = `I understand you're asking about: "${userMessage.substring(0, 50)}..."\n\n[This is a placeholder response. In production, this would be generated by an AI model with access to your learning context and medical knowledge.]\n\nHow can I help you further?`;
  }

  // Estimate token counts (rough approximation)
  const inputTokens = Math.ceil(userMessage.length / 4);
  const outputTokens = Math.ceil(response.length / 4);

  return {
    response,
    tokenUsage: { input: inputTokens, output: outputTokens },
  };
}

/**
 * Apply a recommendation based on its type.
 * Integrates with mission and practice services.
 */
async function applyRecommendation(recommendation: {
  type: string;
  payload: unknown;
  userId: string;
  studyPlanId?: string | null;
}): Promise<{ success: boolean; message: string; createdId?: string }> {
  const payload = recommendation.payload as Record<string, unknown>;

  switch (recommendation.type as RecommendationType) {
    case "ADD_MISSION": {
      // TODO: Integrate with mission.service to create a new mission
      // const mission = await missionService.createMission({
      //   userId: recommendation.userId,
      //   ...payload,
      // });
      return {
        success: true,
        message: "Mission creation recommendation noted. Integration pending.",
        // createdId: mission.id,
      };
    }

    case "ADD_MISSION_ITEM": {
      // TODO: Integrate with mission.service to add mission item
      // const item = await missionService.createMissionItem({
      //   missionId: recommendation.studyPlanId,
      //   ...payload,
      // });
      return {
        success: true,
        message:
          "Mission item creation recommendation noted. Integration pending.",
      };
    }

    case "SCHEDULE_BLOCK": {
      // TODO: Integrate with mission.service to create scheduled block
      // const block = await missionService.createScheduledBlock({
      //   userId: recommendation.userId,
      //   missionId: recommendation.studyPlanId,
      //   ...payload,
      // });
      return {
        success: true,
        message:
          "Schedule block creation recommendation noted. Integration pending.",
      };
    }

    case "ADJUST_DIFFICULTY": {
      // TODO: Update user preferences or practice settings
      return {
        success: true,
        message:
          "Difficulty adjustment recommendation noted. Integration pending.",
      };
    }

    case "REVIEW_TOPIC": {
      // TODO: Create a practice session focused on the topic
      // const session = await practiceService.startSession({
      //   userId: recommendation.userId,
      //   ...payload,
      // });
      return {
        success: true,
        message: "Topic review recommendation noted. Integration pending.",
      };
    }

    default:
      return {
        success: false,
        message: `Unknown recommendation type: ${recommendation.type}`,
      };
  }
}
