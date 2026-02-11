/**
 * Tests for mission definition resolver
 * Validates adapter mapping from fixtures and BFF StudyPlan
 */

import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

// Mock the api module - use vi.hoisted for the mock function
const mockApi = vi.hoisted(() => vi.fn());

// Mock the api module
vi.mock("@/lib/api", () => ({
  api: mockApi,
}));

// Mock @/compat/oos-stubs module with fixture definitions
vi.mock("@/compat/oos-stubs", () => ({
  missionDefinitions: [
    {
      id: "mission.test-solo-study",
      version: "0.1",
      title: "Test Solo Study",
      description: "A test solo study mission",
      kind: "study",
      mode: "solo",
      difficulty: "Medium",
      estimatedDurationMinutes: 60,
      layout: "FocusSplit",
      tools: [
        { toolId: "glia.notes", placement: { slot: "primary", defaultOpen: true } },
      ],
      steps: [
        { id: "s1", title: "Step 1", kind: "instruction", completion: { kind: "manual" } },
      ],
    },
    {
      id: "mission.test-pod-lecture",
      version: "0.1",
      title: "Test Pod Lecture",
      kind: "lecture",
      mode: "pod",
      layout: "TabsWorkspace",
      tools: [],
      steps: [],
    },
    {
      id: "mission.master-organic-chemistry",
      version: "0.1",
      title: "Master Organic Chemistry",
      kind: "study",
      mode: "solo",
      layout: "FocusSplit",
      tools: [],
      steps: [],
    },
  ],
}));

// Import AFTER mocks are set up
import { resolveMissionDefinition, getAvailableFixtureIds } from "./resolveMissionDefinition";

describe("resolveMissionDefinition", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi.mockReset();
  });

  afterEach(() => {
    vi.resetModules();
  });

  describe("fixture resolution", () => {
    it("should resolve fixture definition by exact ID", async () => {
      const result = await resolveMissionDefinition("mission.test-solo-study");

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.definition.id).toBe("mission.test-solo-study");
        expect(result.data.source).toBe("fixture");
        expect(result.data.definition.mode).toBe("solo");
      }
    });

    it("should resolve fixture definition with mission. prefix added", async () => {
      const result = await resolveMissionDefinition("test-solo-study");

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.source).toBe("fixture");
      }
    });

    it("should return error for non-existent fixture", async () => {
      const result = await resolveMissionDefinition("non-existent-mission");

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.type).toBe("not_found");
      }
    });
  });

  describe("legacy ID resolution", () => {
    it("should fallback to default fixture for legacy mission- IDs", async () => {
      // Legacy local storage IDs start with mission-
      const result = await resolveMissionDefinition("mission-active-demo");

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.source).toBe("fixture");
        expect(result.data.sourceId).toBe("mission.master-organic-chemistry");
      }
    });
  });

  describe("BFF resolution", () => {
    it("should fetch from BFF for cm-prefixed IDs", async () => {
      const mockMission = {
        data: {
          id: "cm123456",
          userId: "user-1",
          title: "BFF Mission",
          description: "A BFF mission",
          status: "active",
          startDate: "2024-01-01",
          mode: "solo",
          createdAt: "2024-01-01",
          updatedAt: "2024-01-01",
        },
      };

      const mockItems = {
        data: [
          {
            id: "item-1",
            missionId: "cm123456",
            type: "READING",
            title: "Read chapter 1",
            orderIndex: 0,
            status: "pending",
            estimatedMinutes: 30,
            isRequired: true,
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          {
            id: "item-2",
            missionId: "cm123456",
            type: "PRACTICE_BLOCK",
            title: "Practice questions",
            orderIndex: 1,
            status: "pending",
            estimatedMinutes: 20,
            isRequired: true,
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
        ],
        total: 2,
        page: 1,
        pageSize: 50,
        totalPages: 1,
      };

      mockApi
        .mockResolvedValueOnce(mockMission)
        .mockResolvedValueOnce(mockItems);

      const result = await resolveMissionDefinition("cm123456");

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.source).toBe("bff");
        expect(result.data.definition.title).toBe("BFF Mission");
        expect(result.data.definition.steps).toHaveLength(2);
        expect(result.data.definition.steps[0].kind).toBe("deepWork"); // READING -> deepWork
        expect(result.data.definition.steps[1].kind).toBe("practice"); // PRACTICE_BLOCK -> practice
      }
    });

    it("should include glia.media tool for pod missions from BFF", async () => {
      const mockMission = {
        data: {
          id: "cm-pod-123",
          userId: "user-1",
          title: "Pod Mission",
          status: "active",
          startDate: "2024-01-01",
          mode: "pod",
          createdAt: "2024-01-01",
          updatedAt: "2024-01-01",
        },
      };

      const mockItems = {
        data: [],
        total: 0,
        page: 1,
        pageSize: 50,
        totalPages: 0,
      };

      mockApi
        .mockResolvedValueOnce(mockMission)
        .mockResolvedValueOnce(mockItems);

      const result = await resolveMissionDefinition("cm-pod-123");

      expect(result.success).toBe(true);
      if (result.success) {
        const toolIds = result.data.definition.tools.map((t) => t.toolId);
        expect(toolIds).toContain("glia.comms");
        expect(toolIds).toContain("glia.media");
        expect(result.data.definition.mode).toBe("pod");
      }
    });
  });

  describe("layout determination", () => {
    it("should use TabsWorkspace layout for pod missions", async () => {
      const mockMission = {
        data: {
          id: "cm-pod",
          userId: "user-1",
          title: "Pod",
          status: "active",
          startDate: "2024-01-01",
          mode: "pod",
          createdAt: "2024-01-01",
          updatedAt: "2024-01-01",
        },
      };

      mockApi
        .mockResolvedValueOnce(mockMission)
        .mockResolvedValueOnce({ data: [], total: 0, page: 1, pageSize: 50, totalPages: 0 });

      const result = await resolveMissionDefinition("cm-pod");

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.definition.layout).toBe("TabsWorkspace");
      }
    });

    it("should use FocusSplit layout for solo missions", async () => {
      const mockMission = {
        data: {
          id: "cm-solo",
          userId: "user-1",
          title: "Solo",
          status: "active",
          startDate: "2024-01-01",
          mode: "solo",
          createdAt: "2024-01-01",
          updatedAt: "2024-01-01",
        },
      };

      mockApi
        .mockResolvedValueOnce(mockMission)
        .mockResolvedValueOnce({ data: [], total: 0, page: 1, pageSize: 50, totalPages: 0 });

      const result = await resolveMissionDefinition("cm-solo");

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.definition.layout).toBe("FocusSplit");
      }
    });
  });

  describe("step completion mapping", () => {
    it("should map estimatedMinutes to time completion", async () => {
      const mockMission = {
        data: {
          id: "cm-timed",
          userId: "user-1",
          title: "Timed",
          status: "active",
          startDate: "2024-01-01",
          createdAt: "2024-01-01",
          updatedAt: "2024-01-01",
        },
      };

      const mockItems = {
        data: [
          {
            id: "item-1",
            missionId: "cm-timed",
            type: "READING",
            title: "Read",
            orderIndex: 0,
            status: "pending",
            estimatedMinutes: 25,
            isRequired: true,
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
        ],
        total: 1,
        page: 1,
        pageSize: 50,
        totalPages: 1,
      };

      mockApi
        .mockResolvedValueOnce(mockMission)
        .mockResolvedValueOnce(mockItems);

      const result = await resolveMissionDefinition("cm-timed");

      expect(result.success).toBe(true);
      if (result.success) {
        const step = result.data.definition.steps[0];
        expect(step.completion.kind).toBe("time");
        if (step.completion.kind === "time") {
          expect(step.completion.seconds).toBe(25 * 60);
        }
      }
    });

    it("should use manual completion when no estimatedMinutes", async () => {
      const mockMission = {
        data: {
          id: "cm-manual",
          userId: "user-1",
          title: "Manual",
          status: "active",
          startDate: "2024-01-01",
          createdAt: "2024-01-01",
          updatedAt: "2024-01-01",
        },
      };

      const mockItems = {
        data: [
          {
            id: "item-1",
            missionId: "cm-manual",
            type: "REVIEW",
            title: "Review",
            orderIndex: 0,
            status: "pending",
            estimatedMinutes: null,
            isRequired: true,
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
        ],
        total: 1,
        page: 1,
        pageSize: 50,
        totalPages: 1,
      };

      mockApi
        .mockResolvedValueOnce(mockMission)
        .mockResolvedValueOnce(mockItems);

      const result = await resolveMissionDefinition("cm-manual");

      expect(result.success).toBe(true);
      if (result.success) {
        const step = result.data.definition.steps[0];
        expect(step.completion.kind).toBe("manual");
      }
    });
  });
});

describe("getAvailableFixtureIds", () => {
  it("should return list of fixture IDs", async () => {
    const ids = await getAvailableFixtureIds();

    expect(ids).toContain("mission.test-solo-study");
    expect(ids).toContain("mission.test-pod-lecture");
  });
});

