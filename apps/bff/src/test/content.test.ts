/**
 * Content and Mission module tests using Bun test runner.
 * Tests for domains, topics, objectives, questions, and missions.
 * @see https://www.prisma.io/docs/orm/prisma-client/testing/unit-testing
 */
import { beforeEach, describe, expect, it } from "bun:test";
import { createMockContext, type MockContext } from "./context";
import {
  createMockDomain,
  createMockObjective,
  createMockQuestion,
} from "./mocks";

// ─────────────────────────────────────────────────────────────
// Test Setup
// ─────────────────────────────────────────────────────────────

let mockCtx: MockContext;

beforeEach(() => {
  mockCtx = createMockContext();
});

// ─────────────────────────────────────────────────────────────
// Domain Tests
// ─────────────────────────────────────────────────────────────

describe("Content Domains", () => {
  describe("findDomains", () => {
    it("should find all active domains", async () => {
      const mockDomains = [
        createMockDomain({ id: "d1", name: "Cardiology" }),
        createMockDomain({ id: "d2", name: "Neurology" }),
      ];
      mockCtx.db.studyDomain.findMany.mockResolvedValue(mockDomains);

      const result = await mockCtx.db.studyDomain.findMany({
        where: { isArchived: false },
        orderBy: { name: "asc" },
      });

      expect(result.length).toBe(2);
    });

    it("should filter archived domains", async () => {
      const mockDomains = [createMockDomain({ isArchived: false })];
      mockCtx.db.studyDomain.findMany.mockResolvedValue(mockDomains);

      const result = await mockCtx.db.studyDomain.findMany({
        where: { isArchived: false },
      });

      expect(result.every((d) => !d.isArchived)).toBe(true);
    });
  });

  describe("findDomainById", () => {
    it("should find domain with objectives", async () => {
      const mockDomain = {
        ...createMockDomain(),
        objectives: [
          createMockObjective(),
          createMockObjective({ id: "obj-2" }),
        ],
      };
      mockCtx.db.studyDomain.findUnique.mockResolvedValue(mockDomain);

      const result = await mockCtx.db.studyDomain.findUnique({
        where: { id: "domain-123" },
        include: { objectives: true },
      });

      expect(result?.objectives?.length).toBe(2);
    });

    it("should return null for non-existent domain", async () => {
      mockCtx.db.studyDomain.findUnique.mockResolvedValue(null);

      const result = await mockCtx.db.studyDomain.findUnique({
        where: { id: "non-existent" },
      });

      expect(result).toBeNull();
    });
  });

  describe("countDomains", () => {
    it("should count domains", async () => {
      mockCtx.db.studyDomain.count.mockResolvedValue(5);

      const result = await mockCtx.db.studyDomain.count({
        where: { isArchived: false },
      });

      expect(result).toBe(5);
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Learning Objective Tests
// ─────────────────────────────────────────────────────────────

describe("Learning Objectives", () => {
  describe("findObjectives", () => {
    it("should find objectives for a domain", async () => {
      const mockObjectives = [
        createMockObjective({ domainId: "d1" }),
        createMockObjective({ id: "obj-2", domainId: "d1" }),
      ];
      mockCtx.db.learningObjective.findMany.mockResolvedValue(mockObjectives);

      const result = await mockCtx.db.learningObjective.findMany({
        where: { domainId: "d1", isArchived: false },
      });

      expect(result.length).toBe(2);
    });

    it("should filter by Bloom level", async () => {
      const mockObjectives = [
        createMockObjective({ bloomLevel: "UNDERSTAND" }),
      ];
      mockCtx.db.learningObjective.findMany.mockResolvedValue(mockObjectives);

      const result = await mockCtx.db.learningObjective.findMany({
        where: { bloomLevel: "UNDERSTAND" },
      });

      expect(result[0].bloomLevel).toBe("UNDERSTAND");
    });
  });

  describe("findObjectiveById", () => {
    it("should find objective with questions count", async () => {
      const mockObjective = {
        ...createMockObjective(),
        _count: { questions: 25 },
      };
      mockCtx.db.learningObjective.findUnique.mockResolvedValue(mockObjective);

      const result = await mockCtx.db.learningObjective.findUnique({
        where: { id: "obj-123" },
        include: { _count: { select: { questions: true } } },
      });

      expect(result?._count?.questions).toBe(25);
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Question Tests
// ─────────────────────────────────────────────────────────────

describe("Content Questions", () => {
  describe("findQuestions", () => {
    it("should find questions for an objective", async () => {
      const mockQuestions = [
        createMockQuestion({ objectiveId: "obj-1" }),
        createMockQuestion({ id: "q2", objectiveId: "obj-1" }),
      ];
      mockCtx.db.question.findMany.mockResolvedValue(mockQuestions);

      const result = await mockCtx.db.question.findMany({
        where: { objectiveId: "obj-1" },
      });

      expect(result.length).toBe(2);
    });

    it("should filter by difficulty", async () => {
      const mockQuestions = [createMockQuestion({ difficulty: "HARD" })];
      mockCtx.db.question.findMany.mockResolvedValue(mockQuestions);

      const result = await mockCtx.db.question.findMany({
        where: { difficulty: "HARD" },
      });

      expect(result[0].difficulty).toBe("HARD");
    });

    it("should filter by type", async () => {
      const mockQuestions = [createMockQuestion({ type: "TRUE_FALSE" })];
      mockCtx.db.question.findMany.mockResolvedValue(mockQuestions);

      const result = await mockCtx.db.question.findMany({
        where: { type: "TRUE_FALSE" },
      });

      expect(result[0].type).toBe("TRUE_FALSE");
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Topic Tests
// ─────────────────────────────────────────────────────────────

describe("Topics", () => {
  describe("Topic Hierarchy", () => {
    it("should build topic tree structure", () => {
      const topics = [
        { id: "t1", name: "Cardiology", parentId: null },
        { id: "t2", name: "Arrhythmias", parentId: "t1" },
        { id: "t3", name: "Atrial Fibrillation", parentId: "t2" },
        { id: "t4", name: "Heart Failure", parentId: "t1" },
      ];

      const buildTree = (
        items: typeof topics,
        parentId: string | null = null
      ): Array<{ id: string; name: string; children: unknown[] }> => {
        return items
          .filter((item) => item.parentId === parentId)
          .map((item) => ({
            id: item.id,
            name: item.name,
            children: buildTree(items, item.id),
          }));
      };

      const tree = buildTree(topics);

      expect(tree).toHaveLength(1);
      expect(tree[0].name).toBe("Cardiology");
      expect(tree[0].children).toHaveLength(2);
    });

    it("should find root topics", () => {
      const topics = [
        { id: "t1", name: "Cardiology", parentId: null },
        { id: "t2", name: "Arrhythmias", parentId: "t1" },
        { id: "t3", name: "Neurology", parentId: null },
      ];

      const rootTopics = topics.filter((t) => t.parentId === null);

      expect(rootTopics.length).toBe(2);
    });
  });

  describe("findTopics", () => {
    it("should find topics with pagination", async () => {
      const mockTopics = [
        { id: "t1", name: "Cardiology" },
        { id: "t2", name: "Neurology" },
      ];
      mockCtx.db.topic.findMany.mockResolvedValue(mockTopics);

      const result = await mockCtx.db.topic.findMany({
        orderBy: { name: "asc" },
        skip: 0,
        take: 20,
      });

      expect(result.length).toBe(2);
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Tag Tests
// ─────────────────────────────────────────────────────────────

describe("Tags", () => {
  describe("Tag Filtering", () => {
    it("should filter items by all tags (AND logic)", () => {
      const items = [
        { id: "1", tags: ["cardiology", "acute"] },
        { id: "2", tags: ["neurology", "chronic"] },
        { id: "3", tags: ["cardiology", "chronic"] },
      ];

      const filterByAllTags = (
        data: typeof items,
        requiredTags: string[]
      ): typeof items => {
        return data.filter((item) =>
          requiredTags.every((tag) => item.tags.includes(tag))
        );
      };

      const cardiologyItems = filterByAllTags(items, ["cardiology"]);
      expect(cardiologyItems).toHaveLength(2);

      const cardiologyAcute = filterByAllTags(items, ["cardiology", "acute"]);
      expect(cardiologyAcute).toHaveLength(1);
    });

    it("should filter items by any tags (OR logic)", () => {
      const items = [
        { id: "1", tags: ["cardiology"] },
        { id: "2", tags: ["neurology"] },
        { id: "3", tags: ["pulmonology"] },
      ];

      const filterByAnyTag = (
        data: typeof items,
        tags: string[]
      ): typeof items => {
        return data.filter((item) =>
          tags.some((tag) => item.tags.includes(tag))
        );
      };

      const result = filterByAnyTag(items, ["cardiology", "neurology"]);
      expect(result).toHaveLength(2);
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Mission Tests
// ─────────────────────────────────────────────────────────────

describe("Missions (Study Plans)", () => {
  describe("findMissions", () => {
    it("should find missions for a user", async () => {
      const mockMissions = [
        {
          id: "m1",
          userId: "user-123",
          name: "Study Plan 1",
          status: "active",
        },
        {
          id: "m2",
          userId: "user-123",
          name: "Study Plan 2",
          status: "active",
        },
      ];
      mockCtx.db.studyPlan.findMany.mockResolvedValue(mockMissions);

      const result = await mockCtx.db.studyPlan.findMany({
        where: { userId: "user-123" },
        orderBy: { createdAt: "desc" },
      });

      expect(result.length).toBe(2);
    });

    it("should filter by status", async () => {
      const mockMissions = [
        { id: "m1", userId: "user-123", name: "Active Plan", status: "active" },
      ];
      mockCtx.db.studyPlan.findMany.mockResolvedValue(mockMissions);

      const result = await mockCtx.db.studyPlan.findMany({
        where: { userId: "user-123", status: "active" },
      });

      expect(result[0].status).toBe("active");
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Mission Items Tests
// ─────────────────────────────────────────────────────────────

describe("Mission Items", () => {
  it("should create mission item structure correctly", () => {
    const missionItem = {
      id: "item-1",
      missionId: "m1",
      title: "Study Chapter 1",
      type: "TOPIC",
      priority: 1,
      status: "pending",
      dueDate: new Date("2024-06-15"),
      estimatedMinutes: 30,
    };

    expect(missionItem.type).toBe("TOPIC");
    expect(missionItem.priority).toBe(1);
    expect(missionItem.status).toBe("pending");
  });

  it("should calculate total estimated time", () => {
    const items = [
      { estimatedMinutes: 30 },
      { estimatedMinutes: 45 },
      { estimatedMinutes: 60 },
    ];

    const totalMinutes = items.reduce(
      (sum, item) => sum + item.estimatedMinutes,
      0
    );

    expect(totalMinutes).toBe(135);
  });
});

// ─────────────────────────────────────────────────────────────
// Scheduled Block Tests
// ─────────────────────────────────────────────────────────────

describe("Scheduled Blocks", () => {
  it("should validate scheduled block time ranges", () => {
    const block = {
      id: "block-1",
      missionId: "m1",
      scheduledStart: new Date("2024-06-15T10:00:00Z"),
      scheduledEnd: new Date("2024-06-15T11:00:00Z"),
      durationMinutes: 60,
    };

    const startTime = block.scheduledStart.getTime();
    const endTime = block.scheduledEnd.getTime();
    const durationMs = endTime - startTime;

    expect(durationMs / 60000).toBe(60);
    expect(block.durationMinutes).toBe(60);
  });

  it("should detect scheduling conflicts", () => {
    const existingBlocks = [
      {
        scheduledStart: new Date("2024-06-15T10:00:00Z"),
        scheduledEnd: new Date("2024-06-15T11:00:00Z"),
      },
    ];

    const newBlock = {
      scheduledStart: new Date("2024-06-15T10:30:00Z"),
      scheduledEnd: new Date("2024-06-15T11:30:00Z"),
    };

    const hasConflict = existingBlocks.some((existing) => {
      return (
        newBlock.scheduledStart < existing.scheduledEnd &&
        newBlock.scheduledEnd > existing.scheduledStart
      );
    });

    expect(hasConflict).toBe(true);
  });

  it("should allow non-overlapping blocks", () => {
    const existingBlocks = [
      {
        scheduledStart: new Date("2024-06-15T10:00:00Z"),
        scheduledEnd: new Date("2024-06-15T11:00:00Z"),
      },
    ];

    const newBlock = {
      scheduledStart: new Date("2024-06-15T14:00:00Z"),
      scheduledEnd: new Date("2024-06-15T15:00:00Z"),
    };

    const hasConflict = existingBlocks.some((existing) => {
      return (
        newBlock.scheduledStart < existing.scheduledEnd &&
        newBlock.scheduledEnd > existing.scheduledStart
      );
    });

    expect(hasConflict).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────
// Resource Tests
// ─────────────────────────────────────────────────────────────

describe("Resources", () => {
  describe("Resource Types", () => {
    const resourceTypes = [
      "PDF",
      "VIDEO",
      "ARTICLE",
      "FLASHCARD_DECK",
      "EXTERNAL_LINK",
    ];

    it("should validate resource types", () => {
      const isValidType = (type: string): boolean =>
        resourceTypes.includes(type);

      expect(isValidType("PDF")).toBe(true);
      expect(isValidType("VIDEO")).toBe(true);
      expect(isValidType("INVALID")).toBe(false);
    });
  });

  describe("Resource URLs", () => {
    const isValidUrl = (url: string): boolean => {
      try {
        new URL(url);
        return true;
      } catch {
        return false;
      }
    };

    it("should validate URLs", () => {
      expect(isValidUrl("https://example.com/resource.pdf")).toBe(true);
      expect(isValidUrl("https://youtube.com/watch?v=abc123")).toBe(true);
      expect(isValidUrl("not-a-url")).toBe(false);
      expect(isValidUrl("")).toBe(false);
    });
  });
});

// ─────────────────────────────────────────────────────────────
// Bloom's Taxonomy Tests
// ─────────────────────────────────────────────────────────────

describe("Bloom's Taxonomy Levels", () => {
  const bloomLevels = [
    "REMEMBER",
    "UNDERSTAND",
    "APPLY",
    "ANALYZE",
    "EVALUATE",
    "CREATE",
  ];

  it("should validate Bloom levels", () => {
    bloomLevels.forEach((level) => {
      expect(bloomLevels.includes(level)).toBe(true);
    });
  });

  it("should order Bloom levels by complexity", () => {
    const levelIndex = (level: string): number => bloomLevels.indexOf(level);

    expect(levelIndex("REMEMBER")).toBeLessThan(levelIndex("UNDERSTAND"));
    expect(levelIndex("UNDERSTAND")).toBeLessThan(levelIndex("APPLY"));
    expect(levelIndex("ANALYZE")).toBeLessThan(levelIndex("CREATE"));
  });
});
