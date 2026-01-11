/**
 * Content module repository.
 * Data access layer for content operations (domains, topics, objectives, questions, resources).
 */
import type { Prisma } from "../../generated/client";
import { db } from "../../core/db";

interface FindManyParams {
  skip?: number;
  take?: number;
}

interface FindTopicsParams extends FindManyParams {
  domainId?: string;
  parentTopicId?: string;
  includeArchived?: boolean;
}

interface FindObjectivesParams extends FindManyParams {
  domainId?: string;
  topicId?: string;
  difficulty?: string;
  includeArchived?: boolean;
}

interface FindQuestionsParams extends FindManyParams {
  objectiveId?: string;
  topicId?: string;
  difficulty?: string;
  type?: string;
  tags?: string[];
}

interface FindResourcesParams extends FindManyParams {
  topicId?: string;
  objectiveId?: string;
  type?: string;
}

export const contentRepository = {
  // ─────────────────────────────────────────────────────────────
  // Domains
  // ─────────────────────────────────────────────────────────────

  async findDomainById(id: string) {
    return db.studyDomain.findUnique({
      where: { id },
      include: {
        topics: {
          where: { isArchived: false },
          orderBy: { title: "asc" },
        },
        objectives: {
          where: { isArchived: false },
          orderBy: { title: "asc" },
        },
      },
    });
  },

  async findManyDomains(
    params: FindManyParams & { includeArchived?: boolean }
  ) {
    const where: Prisma.StudyDomainWhereInput = params.includeArchived
      ? {}
      : { isArchived: false };

    return db.studyDomain.findMany({
      where,
      skip: params.skip,
      take: params.take,
      orderBy: { name: "asc" },
    });
  },

  async countDomains(params?: { includeArchived?: boolean }) {
    const where: Prisma.StudyDomainWhereInput = params?.includeArchived
      ? {}
      : { isArchived: false };
    return db.studyDomain.count({ where });
  },

  // ─────────────────────────────────────────────────────────────
  // Topics (v2)
  // ─────────────────────────────────────────────────────────────

  async findTopicById(id: string) {
    return db.topic.findUnique({
      where: { id },
      include: {
        domain: true,
        parentTopic: true,
        childTopics: {
          where: { isArchived: false },
          orderBy: { title: "asc" },
        },
        objectives: {
          where: { isArchived: false },
          orderBy: { title: "asc" },
        },
        resources: true,
        topicTags: {
          include: { tag: true },
        },
      },
    });
  },

  async findManyTopics(params: FindTopicsParams) {
    const where: Prisma.TopicWhereInput = {};

    if (params.domainId) {
      where.domainId = params.domainId;
    }
    if (params.parentTopicId !== undefined) {
      where.parentTopicId = params.parentTopicId;
    }
    if (!params.includeArchived) {
      where.isArchived = false;
    }

    return db.topic.findMany({
      where,
      skip: params.skip,
      take: params.take,
      orderBy: { title: "asc" },
      include: {
        domain: true,
        _count: {
          select: {
            objectives: true,
            childTopics: true,
          },
        },
      },
    });
  },

  async countTopics(params: { domainId?: string; includeArchived?: boolean }) {
    const where: Prisma.TopicWhereInput = {};

    if (params.domainId) {
      where.domainId = params.domainId;
    }
    if (!params.includeArchived) {
      where.isArchived = false;
    }

    return db.topic.count({ where });
  },

  async findTopicHierarchy(domainId: string) {
    // Get all root topics (no parent) for a domain
    return db.topic.findMany({
      where: {
        domainId,
        parentTopicId: null,
        isArchived: false,
      },
      include: {
        childTopics: {
          where: { isArchived: false },
          include: {
            childTopics: {
              where: { isArchived: false },
            },
          },
        },
      },
      orderBy: { title: "asc" },
    });
  },

  // ─────────────────────────────────────────────────────────────
  // Learning Objectives
  // ─────────────────────────────────────────────────────────────

  async findObjectiveById(id: string) {
    return db.learningObjective.findUnique({
      where: { id },
      include: {
        domain: true,
        topic: true,
        questions: {
          orderBy: { createdAt: "desc" },
          take: 10,
        },
        resources: {
          include: { resource: true },
        },
        objectiveTags: {
          include: { tag: true },
        },
      },
    });
  },

  async findManyObjectives(params: FindObjectivesParams) {
    const where: Prisma.LearningObjectiveWhereInput = {};

    if (params.domainId) {
      where.domainId = params.domainId;
    }
    if (params.topicId) {
      where.topicId = params.topicId;
    }
    if (params.difficulty) {
      where.difficulty = params.difficulty;
    }
    if (!params.includeArchived) {
      where.isArchived = false;
    }

    return db.learningObjective.findMany({
      where,
      skip: params.skip,
      take: params.take,
      orderBy: { title: "asc" },
      include: {
        domain: true,
        topic: true,
        _count: {
          select: { questions: true },
        },
      },
    });
  },

  async countObjectives(params: {
    domainId?: string;
    topicId?: string;
    includeArchived?: boolean;
  }) {
    const where: Prisma.LearningObjectiveWhereInput = {};

    if (params.domainId) {
      where.domainId = params.domainId;
    }
    if (params.topicId) {
      where.topicId = params.topicId;
    }
    if (!params.includeArchived) {
      where.isArchived = false;
    }

    return db.learningObjective.count({ where });
  },

  // ─────────────────────────────────────────────────────────────
  // Questions
  // ─────────────────────────────────────────────────────────────

  async findQuestionById(id: string) {
    return db.question.findUnique({
      where: { id },
      include: {
        objective: {
          include: {
            domain: true,
            topic: true,
          },
        },
        questionTags: {
          include: { tag: true },
        },
      },
    });
  },

  async findManyQuestions(params: FindQuestionsParams) {
    const where: Prisma.QuestionWhereInput = {};

    if (params.objectiveId) {
      where.objectiveId = params.objectiveId;
    }
    if (params.difficulty) {
      where.difficulty = params.difficulty;
    }
    if (params.type) {
      where.type = params.type;
    }
    if (params.topicId) {
      where.objective = {
        topicId: params.topicId,
      };
    }
    if (params.tags && params.tags.length > 0) {
      // Filter by tags (legacy string array or v2 join table)
      where.OR = [
        { tags: { hasSome: params.tags } },
        {
          questionTags: {
            some: {
              tag: {
                name: { in: params.tags },
              },
            },
          },
        },
      ];
    }

    return db.question.findMany({
      where,
      skip: params.skip,
      take: params.take,
      orderBy: { createdAt: "desc" },
      include: {
        objective: {
          select: {
            id: true,
            title: true,
            domainId: true,
            topicId: true,
          },
        },
      },
    });
  },

  async countQuestions(params: {
    objectiveId?: string;
    difficulty?: string;
    type?: string;
    topicId?: string;
  }) {
    const where: Prisma.QuestionWhereInput = {};

    if (params.objectiveId) {
      where.objectiveId = params.objectiveId;
    }
    if (params.difficulty) {
      where.difficulty = params.difficulty;
    }
    if (params.type) {
      where.type = params.type;
    }
    if (params.topicId) {
      where.objective = {
        topicId: params.topicId,
      };
    }

    return db.question.count({ where });
  },

  async findRandomQuestions(params: {
    objectiveIds?: string[];
    topicId?: string;
    difficulty?: string;
    limit: number;
  }) {
    const where: Prisma.QuestionWhereInput = {};

    if (params.objectiveIds && params.objectiveIds.length > 0) {
      where.objectiveId = { in: params.objectiveIds };
    }
    if (params.topicId) {
      where.objective = { topicId: params.topicId };
    }
    if (params.difficulty) {
      where.difficulty = params.difficulty;
    }

    // Use raw query for random selection (more efficient than orderBy: random)
    const count = await db.question.count({ where });
    const skip = Math.max(
      0,
      Math.floor(Math.random() * (count - params.limit))
    );

    return db.question.findMany({
      where,
      skip,
      take: params.limit,
      include: {
        objective: {
          select: { id: true, title: true, domainId: true },
        },
      },
    });
  },

  // ─────────────────────────────────────────────────────────────
  // Resources (v2)
  // ─────────────────────────────────────────────────────────────

  async findResourceById(id: string) {
    return db.resource.findUnique({
      where: { id },
      include: {
        topics: true,
        objectives: {
          include: { objective: true },
        },
        resourceTags: {
          include: { tag: true },
        },
      },
    });
  },

  async findManyResources(params: FindResourcesParams) {
    const where: Prisma.ResourceWhereInput = {};

    if (params.type) {
      where.type = params.type;
    }
    if (params.topicId) {
      where.topics = {
        some: { id: params.topicId },
      };
    }
    if (params.objectiveId) {
      where.objectives = {
        some: { objectiveId: params.objectiveId },
      };
    }

    return db.resource.findMany({
      where,
      skip: params.skip,
      take: params.take,
      orderBy: { createdAt: "desc" },
    });
  },

  async countResources(params: {
    type?: string;
    topicId?: string;
    objectiveId?: string;
  }) {
    const where: Prisma.ResourceWhereInput = {};

    if (params.type) {
      where.type = params.type;
    }
    if (params.topicId) {
      where.topics = {
        some: { id: params.topicId },
      };
    }
    if (params.objectiveId) {
      where.objectives = {
        some: { objectiveId: params.objectiveId },
      };
    }

    return db.resource.count({ where });
  },

  // ─────────────────────────────────────────────────────────────
  // Tags (v2)
  // ─────────────────────────────────────────────────────────────

  async findAllTags() {
    return db.tag.findMany({
      orderBy: { name: "asc" },
      include: {
        _count: {
          select: {
            topicTags: true,
            objectiveTags: true,
            questionTags: true,
            resourceTags: true,
          },
        },
      },
    });
  },

  async findTagById(id: string) {
    return db.tag.findUnique({
      where: { id },
      include: {
        topicTags: { include: { topic: true } },
        objectiveTags: { include: { objective: true } },
        questionTags: { include: { question: true } },
        resourceTags: { include: { resource: true } },
      },
    });
  },

  async findTagByName(name: string) {
    return db.tag.findUnique({
      where: { name },
    });
  },
};
