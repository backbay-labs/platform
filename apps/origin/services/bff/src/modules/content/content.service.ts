/**
 * Content module service.
 * Business logic for content (domains, topics, objectives, questions, resources).
 */
import { contentRepository } from "./content.repository";
import { NotFoundError } from "../../core/errors";
import type { PaginationParams } from "../../core/types";

interface ListDomainsParams extends PaginationParams {
  includeArchived?: boolean;
}

interface ListTopicsParams extends PaginationParams {
  domainId?: string;
  parentTopicId?: string;
  includeArchived?: boolean;
}

interface ListObjectivesParams extends PaginationParams {
  domainId?: string;
  topicId?: string;
  difficulty?: string;
  includeArchived?: boolean;
}

interface ListQuestionsParams extends PaginationParams {
  objectiveId?: string;
  topicId?: string;
  difficulty?: string;
  type?: string;
  tags?: string[];
}

interface ListResourcesParams extends PaginationParams {
  topicId?: string;
  objectiveId?: string;
  type?: string;
}

export const contentService = {
  // ─────────────────────────────────────────────────────────────
  // Domains
  // ─────────────────────────────────────────────────────────────

  /**
   * List study domains with pagination.
   */
  async listDomains(params: ListDomainsParams) {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const skip = (page - 1) * pageSize;

    const [data, total] = await Promise.all([
      contentRepository.findManyDomains({
        skip,
        take: pageSize,
        includeArchived: params.includeArchived,
      }),
      contentRepository.countDomains({ includeArchived: params.includeArchived }),
    ]);

    return { data, total };
  },

  /**
   * Get a single domain by ID.
   */
  async getDomain(id: string) {
    const domain = await contentRepository.findDomainById(id);
    if (!domain) {
      throw new NotFoundError("Domain", id);
    }
    return domain;
  },

  // ─────────────────────────────────────────────────────────────
  // Topics (v2)
  // ─────────────────────────────────────────────────────────────

  /**
   * List topics with optional domain filter.
   */
  async listTopics(params: ListTopicsParams) {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const skip = (page - 1) * pageSize;

    const [data, total] = await Promise.all([
      contentRepository.findManyTopics({
        domainId: params.domainId,
        parentTopicId: params.parentTopicId,
        includeArchived: params.includeArchived,
        skip,
        take: pageSize,
      }),
      contentRepository.countTopics({
        domainId: params.domainId,
        includeArchived: params.includeArchived,
      }),
    ]);

    return { data, total };
  },

  /**
   * Get a single topic by ID.
   */
  async getTopic(id: string) {
    const topic = await contentRepository.findTopicById(id);
    if (!topic) {
      throw new NotFoundError("Topic", id);
    }
    return topic;
  },

  /**
   * Get topic hierarchy for a domain (tree structure).
   */
  async getTopicHierarchy(domainId: string) {
    // First verify domain exists
    const domain = await contentRepository.findDomainById(domainId);
    if (!domain) {
      throw new NotFoundError("Domain", domainId);
    }

    return contentRepository.findTopicHierarchy(domainId);
  },

  // ─────────────────────────────────────────────────────────────
  // Learning Objectives
  // ─────────────────────────────────────────────────────────────

  /**
   * List learning objectives with optional filters.
   */
  async listObjectives(params: ListObjectivesParams) {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const skip = (page - 1) * pageSize;

    const [data, total] = await Promise.all([
      contentRepository.findManyObjectives({
        domainId: params.domainId,
        topicId: params.topicId,
        difficulty: params.difficulty,
        includeArchived: params.includeArchived,
        skip,
        take: pageSize,
      }),
      contentRepository.countObjectives({
        domainId: params.domainId,
        topicId: params.topicId,
        includeArchived: params.includeArchived,
      }),
    ]);

    return { data, total };
  },

  /**
   * Get a single objective by ID.
   */
  async getObjective(id: string) {
    const objective = await contentRepository.findObjectiveById(id);
    if (!objective) {
      throw new NotFoundError("Learning Objective", id);
    }
    return objective;
  },

  // ─────────────────────────────────────────────────────────────
  // Questions
  // ─────────────────────────────────────────────────────────────

  /**
   * List questions with optional filters.
   */
  async listQuestions(params: ListQuestionsParams) {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const skip = (page - 1) * pageSize;

    const [data, total] = await Promise.all([
      contentRepository.findManyQuestions({
        objectiveId: params.objectiveId,
        topicId: params.topicId,
        difficulty: params.difficulty,
        type: params.type,
        tags: params.tags,
        skip,
        take: pageSize,
      }),
      contentRepository.countQuestions({
        objectiveId: params.objectiveId,
        topicId: params.topicId,
        difficulty: params.difficulty,
        type: params.type,
      }),
    ]);

    return { data, total };
  },

  /**
   * Get a single question by ID.
   */
  async getQuestion(id: string) {
    const question = await contentRepository.findQuestionById(id);
    if (!question) {
      throw new NotFoundError("Question", id);
    }
    return question;
  },

  /**
   * Get random questions for practice.
   */
  async getRandomQuestions(params: {
    objectiveIds?: string[];
    topicId?: string;
    difficulty?: string;
    limit?: number;
  }) {
    return contentRepository.findRandomQuestions({
      objectiveIds: params.objectiveIds,
      topicId: params.topicId,
      difficulty: params.difficulty,
      limit: params.limit ?? 10,
    });
  },

  // ─────────────────────────────────────────────────────────────
  // Resources (v2)
  // ─────────────────────────────────────────────────────────────

  /**
   * List resources with optional filters.
   */
  async listResources(params: ListResourcesParams) {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const skip = (page - 1) * pageSize;

    const [data, total] = await Promise.all([
      contentRepository.findManyResources({
        topicId: params.topicId,
        objectiveId: params.objectiveId,
        type: params.type,
        skip,
        take: pageSize,
      }),
      contentRepository.countResources({
        topicId: params.topicId,
        objectiveId: params.objectiveId,
        type: params.type,
      }),
    ]);

    return { data, total };
  },

  /**
   * Get a single resource by ID.
   */
  async getResource(id: string) {
    const resource = await contentRepository.findResourceById(id);
    if (!resource) {
      throw new NotFoundError("Resource", id);
    }
    return resource;
  },

  // ─────────────────────────────────────────────────────────────
  // Tags (v2)
  // ─────────────────────────────────────────────────────────────

  /**
   * List all tags with usage counts.
   */
  async listTags() {
    return contentRepository.findAllTags();
  },

  /**
   * Get a tag by ID with related content.
   */
  async getTag(id: string) {
    const tag = await contentRepository.findTagById(id);
    if (!tag) {
      throw new NotFoundError("Tag", id);
    }
    return tag;
  },
};
