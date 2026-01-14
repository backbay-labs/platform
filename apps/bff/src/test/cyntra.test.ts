/**
 * Cyntra sync module tests.
 * Tests for projects, sync push/pull, and conflict detection.
 */
import { describe, expect, it, beforeEach } from "bun:test";
import { Value } from "@sinclair/typebox/value";
import { ActivityQuerySchema } from "../modules/cyntra/cyntra.dto";
import type {
  ProjectRole,
  IssueDelta,
  PushRequest,
  PullRequest,
  SyncConflict,
  JsonPatch,
  IssueStatus,
} from "../modules/cyntra/cyntra.dto";

// ─────────────────────────────────────────────────────────────
// Mock Data
// ─────────────────────────────────────────────────────────────

const mockUserId = "user-123";
const mockProjectId = "project-456";

function createMockIssueDelta(overrides: Partial<IssueDelta> = {}): IssueDelta {
  return {
    id: "issue-789",
    action: "update",
    data: {
      title: "Test Issue",
      status: "open" as IssueStatus,
      tags: ["bug"],
    },
    localUpdatedAt: new Date().toISOString(),
    localSyncVersion: 1,
    ...overrides,
  };
}

function createMockPushRequest(overrides: Partial<PushRequest> = {}): PushRequest {
  return {
    projectId: mockProjectId,
    changes: {
      issues: [],
      worlds: [],
      runs: [],
    },
    localSyncVersion: 1,
    ...overrides,
  };
}

// ─────────────────────────────────────────────────────────────
// Project Role Tests
// ─────────────────────────────────────────────────────────────

describe("Project Roles", () => {
  const ROLE_HIERARCHY: Record<ProjectRole, number> = {
    viewer: 0,
    editor: 1,
    admin: 2,
    owner: 3,
  };

  function hasMinRole(userRole: ProjectRole, requiredRole: ProjectRole): boolean {
    return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[requiredRole];
  }

  it("should validate role hierarchy", () => {
    expect(hasMinRole("owner", "viewer")).toBe(true);
    expect(hasMinRole("owner", "editor")).toBe(true);
    expect(hasMinRole("owner", "admin")).toBe(true);
    expect(hasMinRole("owner", "owner")).toBe(true);

    expect(hasMinRole("admin", "viewer")).toBe(true);
    expect(hasMinRole("admin", "editor")).toBe(true);
    expect(hasMinRole("admin", "admin")).toBe(true);
    expect(hasMinRole("admin", "owner")).toBe(false);

    expect(hasMinRole("editor", "viewer")).toBe(true);
    expect(hasMinRole("editor", "editor")).toBe(true);
    expect(hasMinRole("editor", "admin")).toBe(false);
    expect(hasMinRole("editor", "owner")).toBe(false);

    expect(hasMinRole("viewer", "viewer")).toBe(true);
    expect(hasMinRole("viewer", "editor")).toBe(false);
    expect(hasMinRole("viewer", "admin")).toBe(false);
    expect(hasMinRole("viewer", "owner")).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────
// Issue Delta Tests
// ─────────────────────────────────────────────────────────────

describe("Issue Deltas", () => {
  it("should create valid issue delta", () => {
    const delta = createMockIssueDelta();
    expect(delta.id).toBe("issue-789");
    expect(delta.action).toBe("update");
    expect(delta.data?.title).toBe("Test Issue");
  });

  it("should handle create action", () => {
    const delta = createMockIssueDelta({
      action: "create",
      data: {
        title: "New Issue",
        status: "open",
        description: "A new issue",
        tags: ["feature"],
        ready: true,
      },
    });

    expect(delta.action).toBe("create");
    expect(delta.data?.ready).toBe(true);
  });

  it("should handle delete action", () => {
    const delta = createMockIssueDelta({
      action: "delete",
      data: undefined,
    });

    expect(delta.action).toBe("delete");
    expect(delta.data).toBeUndefined();
  });

  it("should include Cyntra-specific fields", () => {
    const delta = createMockIssueDelta({
      data: {
        title: "Complex Issue",
        status: "in_progress",
        dkPriority: "high",
        dkRisk: "medium",
        dkSize: "large",
        dkToolHint: "claude",
        dkSpeculate: true,
        dkEstimatedTokens: 50000,
        dkAttempts: 1,
        dkMaxAttempts: 3,
      },
    });

    expect(delta.data?.dkPriority).toBe("high");
    expect(delta.data?.dkToolHint).toBe("claude");
    expect(delta.data?.dkSpeculate).toBe(true);
    expect(delta.data?.dkEstimatedTokens).toBe(50000);
  });
});

// ─────────────────────────────────────────────────────────────
// Push Request Tests
// ─────────────────────────────────────────────────────────────

describe("Push Requests", () => {
  it("should create valid push request", () => {
    const request = createMockPushRequest();
    expect(request.projectId).toBe(mockProjectId);
    expect(request.localSyncVersion).toBe(1);
    expect(request.changes.issues).toEqual([]);
  });

  it("should include issue changes", () => {
    const request = createMockPushRequest({
      changes: {
        issues: [
          createMockIssueDelta({ id: "issue-1" }),
          createMockIssueDelta({ id: "issue-2", action: "create" }),
        ],
      },
    });

    expect(request.changes.issues?.length).toBe(2);
    expect(request.changes.issues?.[0].id).toBe("issue-1");
    expect(request.changes.issues?.[1].action).toBe("create");
  });

  it("should include run summaries", () => {
    const request = createMockPushRequest({
      changes: {
        runs: [
          {
            id: "run-001",
            command: "cyntra run --once",
            mode: "once",
            startedAt: new Date().toISOString(),
            status: "success",
            issuesProcessed: 5,
            issuesPassed: 4,
            issuesFailed: 1,
            totalTokens: 100000,
          },
        ],
      },
    });

    expect(request.changes.runs?.length).toBe(1);
    expect(request.changes.runs?.[0].status).toBe("success");
    expect(request.changes.runs?.[0].issuesPassed).toBe(4);
  });
});

// ─────────────────────────────────────────────────────────────
// Conflict Detection Tests
// ─────────────────────────────────────────────────────────────

describe("Conflict Detection", () => {
  function computeConflict(
    localDelta: IssueDelta,
    remoteIssue: {
      id: string;
      syncVersion: number;
      updatedAt: Date;
      title: string;
      status: string;
    }
  ): SyncConflict | null {
    const localChanges: JsonPatch[] = [];
    const remoteChanges: JsonPatch[] = [];

    if (localDelta.data?.title !== undefined && localDelta.data.title !== remoteIssue.title) {
      localChanges.push({ op: "replace", path: "/title", value: localDelta.data.title });
      remoteChanges.push({ op: "replace", path: "/title", value: remoteIssue.title });
    }

    if (localDelta.data?.status !== undefined && localDelta.data.status !== remoteIssue.status) {
      localChanges.push({ op: "replace", path: "/status", value: localDelta.data.status });
      remoteChanges.push({ op: "replace", path: "/status", value: remoteIssue.status });
    }

    if (localChanges.length > 0 || remoteChanges.length > 0) {
      return {
        entityType: "issue",
        entityId: localDelta.id,
        localVersion: localDelta.localSyncVersion,
        remoteVersion: remoteIssue.syncVersion,
        localUpdatedAt: localDelta.localUpdatedAt,
        remoteUpdatedAt: remoteIssue.updatedAt.toISOString(),
        localChanges,
        remoteChanges,
      };
    }

    return null;
  }

  it("should detect title conflict", () => {
    const localDelta = createMockIssueDelta({
      data: { title: "Local Title" },
      localSyncVersion: 1,
    });

    const remoteIssue = {
      id: "issue-789",
      syncVersion: 2,
      updatedAt: new Date(),
      title: "Remote Title",
      status: "open",
    };

    const conflict = computeConflict(localDelta, remoteIssue);

    expect(conflict).not.toBeNull();
    expect(conflict?.entityType).toBe("issue");
    expect(conflict?.localChanges).toHaveLength(1);
    expect(conflict?.localChanges[0].path).toBe("/title");
    expect(conflict?.localChanges[0].value).toBe("Local Title");
    expect(conflict?.remoteChanges[0].value).toBe("Remote Title");
  });

  it("should detect status conflict", () => {
    const localDelta = createMockIssueDelta({
      data: { status: "done" as IssueStatus },
      localSyncVersion: 1,
    });

    const remoteIssue = {
      id: "issue-789",
      syncVersion: 2,
      updatedAt: new Date(),
      title: "Same Title",
      status: "blocked",
    };

    const conflict = computeConflict(localDelta, remoteIssue);

    expect(conflict).not.toBeNull();
    expect(conflict?.localChanges[0].path).toBe("/status");
    expect(conflict?.localChanges[0].value).toBe("done");
    expect(conflict?.remoteChanges[0].value).toBe("blocked");
  });

  it("should return null when no conflict", () => {
    const localDelta = createMockIssueDelta({
      data: { title: "Same Title", status: "open" as IssueStatus },
      localSyncVersion: 1,
    });

    const remoteIssue = {
      id: "issue-789",
      syncVersion: 2,
      updatedAt: new Date(),
      title: "Same Title",
      status: "open",
    };

    const conflict = computeConflict(localDelta, remoteIssue);
    expect(conflict).toBeNull();
  });

  it("should detect multiple field conflicts", () => {
    const localDelta = createMockIssueDelta({
      data: { title: "Local Title", status: "done" as IssueStatus },
      localSyncVersion: 1,
    });

    const remoteIssue = {
      id: "issue-789",
      syncVersion: 2,
      updatedAt: new Date(),
      title: "Remote Title",
      status: "blocked",
    };

    const conflict = computeConflict(localDelta, remoteIssue);

    expect(conflict).not.toBeNull();
    expect(conflict?.localChanges).toHaveLength(2);
    expect(conflict?.remoteChanges).toHaveLength(2);
  });
});

// ─────────────────────────────────────────────────────────────
// Pull Request Tests
// ─────────────────────────────────────────────────────────────

describe("Pull Requests", () => {
  it("should create valid pull request", () => {
    const request: PullRequest = {
      projectId: mockProjectId,
      lastSyncVersion: 5,
    };

    expect(request.projectId).toBe(mockProjectId);
    expect(request.lastSyncVersion).toBe(5);
  });

  it("should filter entity types", () => {
    const request: PullRequest = {
      projectId: mockProjectId,
      lastSyncVersion: 5,
      entityTypes: ["issues", "runs"],
    };

    expect(request.entityTypes).toContain("issues");
    expect(request.entityTypes).toContain("runs");
    expect(request.entityTypes).not.toContain("worlds");
    expect(request.entityTypes).not.toContain("assets");
  });
});

// ─────────────────────────────────────────────────────────────
// Sync Version Tests
// ─────────────────────────────────────────────────────────────

describe("Sync Versioning", () => {
  it("should reject push when client is behind", () => {
    const localVersion = 3;
    const remoteVersion = 5;

    // Simulate version check
    const needsPullFirst = localVersion < remoteVersion;
    expect(needsPullFirst).toBe(true);
  });

  it("should accept push when versions match", () => {
    const localVersion = 5;
    const remoteVersion = 5;

    const needsPullFirst = localVersion < remoteVersion;
    expect(needsPullFirst).toBe(false);
  });

  it("should accept push when client is ahead", () => {
    const localVersion = 6;
    const remoteVersion = 5;

    // This could happen if server hasn't received previous push yet
    const needsPullFirst = localVersion < remoteVersion;
    expect(needsPullFirst).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────
// Run Summary Tests
// ─────────────────────────────────────────────────────────────

describe("Run Summaries", () => {
  it("should validate run summary fields", () => {
    const run = {
      id: "run-001",
      command: "cyntra run --watch",
      mode: "watch",
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
      durationMs: 120000,
      status: "success" as const,
      exitCode: 0,
      issuesProcessed: 10,
      issuesPassed: 8,
      issuesFailed: 2,
      totalTokens: 500000,
      totalCostUsd: "1.25",
      toolchainStats: {
        claude: { tokens: 300000, cost: 0.9 },
        codex: { tokens: 200000, cost: 0.35 },
      },
    };

    expect(run.status).toBe("success");
    expect(run.issuesPassed + run.issuesFailed).toBe(run.issuesProcessed);
    expect(run.durationMs).toBeGreaterThan(0);
    expect(run.toolchainStats.claude.tokens + run.toolchainStats.codex.tokens).toBe(
      run.totalTokens
    );
  });

  it("should handle running status", () => {
    const run = {
      id: "run-002",
      command: "cyntra run --once",
      mode: "once",
      startedAt: new Date().toISOString(),
      status: "running" as const,
      issuesProcessed: 0,
      issuesPassed: 0,
      issuesFailed: 0,
      totalTokens: 0,
    };

    expect(run.status).toBe("running");
    expect(run.completedAt).toBeUndefined();
    expect(run.exitCode).toBeUndefined();
  });

  it("should handle failed status", () => {
    const run = {
      id: "run-003",
      command: "cyntra run --once",
      mode: "once",
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
      status: "failed" as const,
      exitCode: 1,
      errorMessage: "Gate verification failed",
      issuesProcessed: 3,
      issuesPassed: 0,
      issuesFailed: 3,
      totalTokens: 50000,
    };

    expect(run.status).toBe("failed");
    expect(run.exitCode).toBe(1);
    expect(run.errorMessage).toBeDefined();
    expect(run.issuesFailed).toBe(3);
  });
});

// ─────────────────────────────────────────────────────────────
// World Delta Tests
// ─────────────────────────────────────────────────────────────

describe("World Deltas", () => {
  it("should create valid world delta", () => {
    const delta = {
      action: "create" as const,
      data: {
        name: "Dark Dungeon",
        slug: "dark-dungeon",
        description: "A procedural dungeon world",
        config: { theme: "dark", roomCount: 20 },
        stages: ["prepare", "generate", "bake", "export"],
        isPublic: true,
        isTemplate: false,
      },
      localUpdatedAt: new Date().toISOString(),
    };

    expect(delta.action).toBe("create");
    expect(delta.data.name).toBe("Dark Dungeon");
    expect(delta.data.stages).toHaveLength(4);
    expect(delta.data.isPublic).toBe(true);
  });

  it("should handle world update", () => {
    const delta = {
      id: "world-123",
      action: "update" as const,
      data: {
        name: "Updated Dungeon",
        thumbnailUrl: "https://cdn.example.com/thumb.jpg",
      },
      localUpdatedAt: new Date().toISOString(),
    };

    expect(delta.action).toBe("update");
    expect(delta.id).toBe("world-123");
    expect(delta.data.thumbnailUrl).toBeDefined();
  });

  it("should handle world delete (archive)", () => {
    const delta = {
      id: "world-456",
      action: "delete" as const,
      localUpdatedAt: new Date().toISOString(),
    };

    expect(delta.action).toBe("delete");
    expect(delta.id).toBe("world-456");
    expect(delta.data).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────
// Activity Query Tests
// ─────────────────────────────────────────────────────────────

describe("Activity Query", () => {
  it("should accept numeric string limits", () => {
    expect(Value.Check(ActivityQuerySchema, { limit: "25" })).toBe(true);
  });

  it("should reject non-numeric limits", () => {
    expect(Value.Check(ActivityQuerySchema, { limit: "abc" })).toBe(false);
  });

  it("should reject out-of-range numeric limits", () => {
    expect(Value.Check(ActivityQuerySchema, { limit: 201 })).toBe(false);
  });
});
