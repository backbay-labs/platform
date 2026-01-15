/**
 * Agent module routes.
 * AI conversations, messages, LLM calls, and recommendations.
 */
import { Elysia, t } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { consumeUsage } from "../../core/usage";
import { paginate, success } from "../../core/types";
import { agentService } from "./agent.service";

export const agentRoutes = new Elysia({
  name: "agent-routes",
  prefix: "/agent",
})
  .use(identityMiddleware)

  // ─────────────────────────────────────────────────────────────
  // Conversations
  // ─────────────────────────────────────────────────────────────

  // List conversations
  .get(
    "/conversations",
    async ({ identity, query }) => {
      const { data, total } = await agentService.listConversations({
        userId: identity.userId,
        status: query.status,
        intent: query.intent,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
      });
      return paginate(data, total, query.page ?? 1, query.pageSize ?? 20);
    },
    {
      query: t.Object({
        status: t.Optional(t.String()),
        intent: t.Optional(t.String()),
        page: t.Optional(t.Number({ minimum: 1 })),
        pageSize: t.Optional(t.Number({ minimum: 1, maximum: 100 })),
      }),
      detail: {
        tags: ["agent"],
        summary: "List conversations",
        description: "Returns paginated list of agent conversations",
      },
    }
  )

  // Start new conversation
  .post(
    "/conversations",
    async ({ identity, body }) => {
      const conversation = await agentService.startConversation({
        userId: identity.userId,
        ...body,
      });
      return success(conversation);
    },
    {
      body: t.Object({
        intent: t.Optional(t.String()),
        mode: t.Optional(t.String()),
        title: t.Optional(t.String()),
        missionId: t.Optional(t.String()),
        topicId: t.Optional(t.String()),
        objectiveId: t.Optional(t.String()),
        sessionId: t.Optional(t.String()),
      }),
      detail: {
        tags: ["agent"],
        summary: "Start conversation",
        description: "Starts a new conversation with the AI agent",
      },
    }
  )

  // Get conversation by ID
  .get(
    "/conversations/:id",
    async ({ identity, params }) => {
      const conversation = await agentService.getConversation(
        params.id,
        identity.userId
      );
      return success(conversation);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["agent"],
        summary: "Get conversation",
        description: "Returns a single conversation with messages",
      },
    }
  )

  // Update conversation
  .patch(
    "/conversations/:id",
    async ({ identity, params, body }) => {
      const conversation = await agentService.updateConversation(
        params.id,
        identity.userId,
        body
      );
      return success(conversation);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        title: t.Optional(t.String()),
        status: t.Optional(t.String()),
        intent: t.Optional(t.String()),
        mode: t.Optional(t.String()),
      }),
      detail: {
        tags: ["agent"],
        summary: "Update conversation",
        description: "Updates conversation metadata",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Messages
  // ─────────────────────────────────────────────────────────────

  // Get messages for conversation
  .get(
    "/conversations/:id/messages",
    async ({ identity, params }) => {
      const messages = await agentService.getMessages(
        params.id,
        identity.userId
      );
      return success(messages);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["agent"],
        summary: "Get messages",
        description: "Returns all messages in a conversation",
      },
    }
  )

  // Send message
  .post(
    "/conversations/:id/messages",
    async ({ identity, params, body }) => {
      await consumeUsage(identity, { agentMessages: 1, llmCalls: 1 });
      const response = await agentService.sendMessage({
        conversationId: params.id,
        userId: identity.userId,
        content: body.content,
      });
      return success(response);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        content: t.String({ minLength: 1 }),
      }),
      detail: {
        tags: ["agent"],
        summary: "Send message",
        description:
          "Sends a message and receives AI response with LLM call tracking",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // LLM Calls (v2)
  // ─────────────────────────────────────────────────────────────

  // Get LLM call history
  .get(
    "/llm-calls",
    async ({ identity, query }) => {
      const { data, total } = await agentService.getLLMCalls({
        userId: identity.userId,
        from: query.from,
        to: query.to,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
      });
      return paginate(data, total, query.page ?? 1, query.pageSize ?? 20);
    },
    {
      query: t.Object({
        from: t.Optional(t.String()),
        to: t.Optional(t.String()),
        page: t.Optional(t.Number({ minimum: 1 })),
        pageSize: t.Optional(t.Number({ minimum: 1, maximum: 100 })),
      }),
      detail: {
        tags: ["agent"],
        summary: "Get LLM call history",
        description: "Returns paginated list of LLM calls for the user",
      },
    }
  )

  // Get LLM usage stats
  .get(
    "/llm-stats",
    async ({ identity, query }) => {
      const stats = await agentService.getLLMStats(
        identity.userId,
        query.from,
        query.to
      );
      return success(stats);
    },
    {
      query: t.Object({
        from: t.Optional(t.String()),
        to: t.Optional(t.String()),
      }),
      detail: {
        tags: ["agent"],
        summary: "Get LLM usage statistics",
        description: "Returns token usage and latency statistics",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Recommendations
  // ─────────────────────────────────────────────────────────────

  // List recommendations
  .get(
    "/recommendations",
    async ({ identity, query }) => {
      const recommendations = await agentService.listRecommendations({
        userId: identity.userId,
        status: query.status,
        type: query.type,
      });
      return success(recommendations);
    },
    {
      query: t.Object({
        status: t.Optional(t.String()),
        type: t.Optional(t.String()),
      }),
      detail: {
        tags: ["agent"],
        summary: "List recommendations",
        description: "Returns AI recommendations for the user",
      },
    }
  )

  // Get pending recommendations
  .get(
    "/recommendations/pending",
    async ({ identity }) => {
      const recommendations = await agentService.getPendingRecommendations(
        identity.userId
      );
      return success(recommendations);
    },
    {
      detail: {
        tags: ["agent"],
        summary: "Get pending recommendations",
        description: "Returns pending AI recommendations awaiting action",
      },
    }
  )

  // Accept recommendation
  .post(
    "/recommendations/:id/accept",
    async ({ identity, params }) => {
      const result = await agentService.acceptRecommendation(
        params.id,
        identity.userId
      );
      return success(result);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["agent"],
        summary: "Accept recommendation",
        description: "Accepts an AI recommendation and applies it",
      },
    }
  )

  // Reject recommendation
  .post(
    "/recommendations/:id/reject",
    async ({ identity, params }) => {
      const result = await agentService.rejectRecommendation(
        params.id,
        identity.userId
      );
      return success(result);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["agent"],
        summary: "Reject recommendation",
        description: "Rejects an AI recommendation",
      },
    }
  )

  // Expire old recommendations
  .post(
    "/recommendations/expire",
    async ({ identity, body }) => {
      const result = await agentService.expireOldRecommendations(
        identity.userId,
        body.daysOld ?? 7
      );
      return success(result);
    },
    {
      body: t.Object({
        daysOld: t.Optional(t.Number({ minimum: 1, maximum: 30 })),
      }),
      detail: {
        tags: ["agent"],
        summary: "Expire old recommendations",
        description: "Marks old pending recommendations as expired",
      },
    }
  );
