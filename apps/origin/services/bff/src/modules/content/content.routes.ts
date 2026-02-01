/**
 * Content module routes.
 * Domains, topics, objectives, questions, and resources.
 */
import { Elysia, t } from "elysia";
import { optionalAuth } from "../../core/auth";
import { paginate, success } from "../../core/types";
import { contentService } from "./content.service";

export const contentRoutes = new Elysia({
  name: "content-routes",
  prefix: "/content",
})
  .use(optionalAuth)

  // ─────────────────────────────────────────────────────────────
  // Domains
  // ─────────────────────────────────────────────────────────────

  // List domains
  .get(
    "/domains",
    async ({ query }) => {
      const { data, total } = await contentService.listDomains({
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
      });
      return paginate(data, total, query.page ?? 1, query.pageSize ?? 20);
    },
    {
      query: t.Object({
        page: t.Optional(t.Number({ minimum: 1 })),
        pageSize: t.Optional(t.Number({ minimum: 1, maximum: 100 })),
      }),
      detail: {
        tags: ["content"],
        summary: "List study domains",
        description: "Returns paginated list of study domains",
      },
    }
  )

  // Get domain by ID
  .get(
    "/domains/:id",
    async ({ params }) => {
      const domain = await contentService.getDomain(params.id);
      return success(domain);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["content"],
        summary: "Get domain by ID",
        description:
          "Returns a single study domain with its topics and objectives",
      },
    }
  )

  // Get topic hierarchy for a domain
  .get(
    "/domains/:id/topics/hierarchy",
    async ({ params }) => {
      const hierarchy = await contentService.getTopicHierarchy(params.id);
      return success(hierarchy);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["content"],
        summary: "Get topic hierarchy",
        description: "Returns hierarchical tree of topics for a domain",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Topics
  // ─────────────────────────────────────────────────────────────

  // List topics (with optional domain filter)
  .get(
    "/topics",
    async ({ query }) => {
      const { data, total } = await contentService.listTopics({
        domainId: query.domainId,
        parentTopicId: query.parentTopicId,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
      });
      return paginate(data, total, query.page ?? 1, query.pageSize ?? 20);
    },
    {
      query: t.Object({
        domainId: t.Optional(t.String()),
        parentTopicId: t.Optional(t.String()),
        page: t.Optional(t.Number({ minimum: 1 })),
        pageSize: t.Optional(t.Number({ minimum: 1, maximum: 100 })),
      }),
      detail: {
        tags: ["content"],
        summary: "List topics",
        description:
          "Returns paginated list of topics, optionally filtered by domain",
      },
    }
  )

  // Get topic by ID
  .get(
    "/topics/:id",
    async ({ params }) => {
      const topic = await contentService.getTopic(params.id);
      return success(topic);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["content"],
        summary: "Get topic by ID",
        description: "Returns a single topic with its objectives and resources",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Learning Objectives
  // ─────────────────────────────────────────────────────────────

  // List objectives (with optional topic/domain filter)
  .get(
    "/objectives",
    async ({ query }) => {
      const { data, total } = await contentService.listObjectives({
        domainId: query.domainId,
        topicId: query.topicId,
        difficulty: query.difficulty,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
      });
      return paginate(data, total, query.page ?? 1, query.pageSize ?? 20);
    },
    {
      query: t.Object({
        domainId: t.Optional(t.String()),
        topicId: t.Optional(t.String()),
        difficulty: t.Optional(t.String()),
        page: t.Optional(t.Number({ minimum: 1 })),
        pageSize: t.Optional(t.Number({ minimum: 1, maximum: 100 })),
      }),
      detail: {
        tags: ["content"],
        summary: "List learning objectives",
        description:
          "Returns paginated list of objectives, optionally filtered",
      },
    }
  )

  // Get objective by ID
  .get(
    "/objectives/:id",
    async ({ params }) => {
      const objective = await contentService.getObjective(params.id);
      return success(objective);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["content"],
        summary: "Get objective by ID",
        description:
          "Returns a single learning objective with questions and resources",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Questions
  // ─────────────────────────────────────────────────────────────

  // List questions (with optional objective filter)
  .get(
    "/questions",
    async ({ query }) => {
      const { data, total } = await contentService.listQuestions({
        objectiveId: query.objectiveId,
        topicId: query.topicId,
        difficulty: query.difficulty,
        type: query.type,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
      });
      return paginate(data, total, query.page ?? 1, query.pageSize ?? 20);
    },
    {
      query: t.Object({
        objectiveId: t.Optional(t.String()),
        topicId: t.Optional(t.String()),
        difficulty: t.Optional(t.String()),
        type: t.Optional(t.String()),
        page: t.Optional(t.Number({ minimum: 1 })),
        pageSize: t.Optional(t.Number({ minimum: 1, maximum: 100 })),
      }),
      detail: {
        tags: ["content"],
        summary: "List questions",
        description: "Returns paginated list of questions, optionally filtered",
      },
    }
  )

  // Get question by ID
  .get(
    "/questions/:id",
    async ({ params }) => {
      const question = await contentService.getQuestion(params.id);
      return success(question);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["content"],
        summary: "Get question by ID",
        description: "Returns a single question with objective info",
      },
    }
  )

  // Get random questions for practice
  .get(
    "/questions/random",
    async ({ query }) => {
      const questions = await contentService.getRandomQuestions({
        objectiveIds: query.objectiveIds?.split(","),
        topicId: query.topicId,
        difficulty: query.difficulty,
        limit: query.limit ?? 10,
      });
      return success(questions);
    },
    {
      query: t.Object({
        objectiveIds: t.Optional(t.String()), // Comma-separated
        topicId: t.Optional(t.String()),
        difficulty: t.Optional(t.String()),
        limit: t.Optional(t.Number({ minimum: 1, maximum: 50 })),
      }),
      detail: {
        tags: ["content"],
        summary: "Get random questions",
        description: "Returns random questions for practice sessions",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Resources
  // ─────────────────────────────────────────────────────────────

  // List resources
  .get(
    "/resources",
    async ({ query }) => {
      const { data, total } = await contentService.listResources({
        topicId: query.topicId,
        objectiveId: query.objectiveId,
        type: query.type,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
      });
      return paginate(data, total, query.page ?? 1, query.pageSize ?? 20);
    },
    {
      query: t.Object({
        topicId: t.Optional(t.String()),
        objectiveId: t.Optional(t.String()),
        type: t.Optional(t.String()),
        page: t.Optional(t.Number({ minimum: 1 })),
        pageSize: t.Optional(t.Number({ minimum: 1, maximum: 100 })),
      }),
      detail: {
        tags: ["content"],
        summary: "List resources",
        description: "Returns paginated list of learning resources",
      },
    }
  )

  // Get resource by ID
  .get(
    "/resources/:id",
    async ({ params }) => {
      const resource = await contentService.getResource(params.id);
      return success(resource);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["content"],
        summary: "Get resource by ID",
        description: "Returns a single learning resource",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Tags
  // ─────────────────────────────────────────────────────────────

  // List all tags
  .get(
    "/tags",
    async () => {
      const tags = await contentService.listTags();
      return success(tags);
    },
    {
      detail: {
        tags: ["content"],
        summary: "List tags",
        description: "Returns all content tags with usage counts",
      },
    }
  )

  // Get tag by ID
  .get(
    "/tags/:id",
    async ({ params }) => {
      const tag = await contentService.getTag(params.id);
      return success(tag);
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      detail: {
        tags: ["content"],
        summary: "Get tag by ID",
        description: "Returns a tag with all related content",
      },
    }
  );
