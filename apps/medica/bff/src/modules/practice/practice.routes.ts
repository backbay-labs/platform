/**
 * Practice module routes.
 * Practice sessions, answers, and learning events.
 */
import { Elysia, t } from "elysia";
import { identityMiddleware } from "../../core/identity";
import { consumeUsage } from "../../core/usage";
import { paginate, success } from "../../core/types";
import { practiceService } from "./practice.service";

export const practiceRoutes = new Elysia({
  name: "practice-routes",
  prefix: "/practice",
})
  .use(identityMiddleware)

  // ─────────────────────────────────────────────────────────────
  // Practice Sessions
  // ─────────────────────────────────────────────────────────────

  // List user's practice sessions
  .get(
    "/sessions",
    async ({ identity, query }) => {
      const { data, total } = await practiceService.listSessions({
        userId: identity.userId,
        status: query.status,
        missionId: query.missionId,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
      });
      return paginate(data, total, query.page ?? 1, query.pageSize ?? 20);
    },
    {
      query: t.Object({
        status: t.Optional(t.String()),
        missionId: t.Optional(t.String()),
        page: t.Optional(t.Number({ minimum: 1 })),
        pageSize: t.Optional(t.Number({ minimum: 1, maximum: 100 })),
      }),
      detail: {
        tags: ["practice"],
        summary: "List practice sessions",
        description: "Returns paginated list of user's practice sessions",
      },
    }
  )

  // Start a new practice session
  .post(
    "/sessions",
    async ({ identity, body }) => {
      const session = await practiceService.startSession({
        userId: identity.userId,
        ...body,
      });
      return success(session);
    },
    {
      body: t.Object({
        missionId: t.Optional(t.String()),
        missionItemId: t.Optional(t.String()),
        scheduledBlockId: t.Optional(t.String()),
        objectiveIds: t.Optional(t.Array(t.String())),
      }),
      detail: {
        tags: ["practice"],
        summary: "Start practice session",
        description: "Starts a new practice session",
      },
    }
  )

  // Get session by ID
  .get(
    "/sessions/:id",
    async ({ identity, params }) => {
      const session = await practiceService.getSession(
        params.id,
        identity.userId
      );
      return success(session);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["practice"],
        summary: "Get session by ID",
        description: "Returns a single practice session with answers",
      },
    }
  )

  // Get session statistics
  .get(
    "/sessions/:id/stats",
    async ({ identity, params }) => {
      const stats = await practiceService.getSessionStats(
        params.id,
        identity.userId
      );
      return success(stats);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["practice"],
        summary: "Get session statistics",
        description: "Returns statistics for a practice session",
      },
    }
  )

  // Get session events
  .get(
    "/sessions/:id/events",
    async ({ identity, params }) => {
      const events = await practiceService.getSessionEvents(
        params.id,
        identity.userId
      );
      return success(events);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["practice"],
        summary: "Get session events",
        description: "Returns all events for a practice session",
      },
    }
  )

  // Complete a session
  .patch(
    "/sessions/:id/complete",
    async ({ identity, params }) => {
      const session = await practiceService.completeSession(
        params.id,
        identity.userId
      );
      return success(session);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["practice"],
        summary: "Complete session",
        description: "Marks a practice session as completed",
      },
    }
  )

  // Abandon a session
  .patch(
    "/sessions/:id/abandon",
    async ({ identity, params }) => {
      const session = await practiceService.abandonSession(
        params.id,
        identity.userId
      );
      return success(session);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["practice"],
        summary: "Abandon session",
        description: "Marks a practice session as abandoned",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Answers
  // ─────────────────────────────────────────────────────────────

  // Submit an answer
  .post(
    "/sessions/:id/answers",
    async ({ identity, params, body }) => {
      await consumeUsage(identity, { practiceQuestions: 1 });
      const answer = await practiceService.submitAnswer({
        sessionId: params.id,
        userId: identity.userId,
        ...body,
      });
      return success(answer);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        questionId: t.String(),
        userAnswer: t.String(),
        timeSpent: t.Number(),
        hintsUsed: t.Optional(t.Number()),
      }),
      detail: {
        tags: ["practice"],
        summary: "Submit answer",
        description: "Submits an answer to a question in the session",
      },
    }
  )

  // Get session answers
  .get(
    "/sessions/:id/answers",
    async ({ identity, params }) => {
      const answers = await practiceService.getSessionAnswers(
        params.id,
        identity.userId
      );
      return success(answers);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["practice"],
        summary: "Get session answers",
        description: "Returns all answers for a practice session",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Events
  // ─────────────────────────────────────────────────────────────

  // List user events
  .get(
    "/events",
    async ({ identity, query }) => {
      const { data, total } = await practiceService.listEvents({
        userId: identity.userId,
        type: query.type,
        from: query.from,
        to: query.to,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 50,
      });
      return paginate(data, total, query.page ?? 1, query.pageSize ?? 50);
    },
    {
      query: t.Object({
        type: t.Optional(t.String()),
        from: t.Optional(t.String()), // ISO date string
        to: t.Optional(t.String()),
        page: t.Optional(t.Number({ minimum: 1 })),
        pageSize: t.Optional(t.Number({ minimum: 1, maximum: 100 })),
      }),
      detail: {
        tags: ["practice"],
        summary: "List events",
        description: "Returns paginated list of practice events",
      },
    }
  )

  // Get recent activity
  .get(
    "/activity",
    async ({ identity, query }) => {
      const activity = await practiceService.getRecentActivity(
        identity.userId,
        query.limit
      );
      return success(activity);
    },
    {
      query: t.Object({
        limit: t.Optional(t.Number({ minimum: 1, maximum: 50 })),
      }),
      detail: {
        tags: ["practice"],
        summary: "Get recent activity",
        description: "Returns recent practice activity events",
      },
    }
  );
