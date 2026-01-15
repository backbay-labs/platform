/**
 * Test context for dependency injection.
 * Based on Prisma's recommended unit testing approach.
 * @see https://www.prisma.io/docs/orm/prisma-client/testing/unit-testing
 */
import type { PrismaClient } from "@prisma/client";
import { mock, type Mock } from "bun:test";

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

/**
 * Real context with actual Prisma client.
 */
export type Context = {
  db: PrismaClient;
};

/**
 * Mock context for testing.
 */
export type MockContext = {
  db: MockPrismaClient;
};

/**
 * Deep mock of PrismaClient for testing.
 */
export interface MockPrismaClient {
  practiceSession: {
    findUnique: Mock<() => Promise<unknown>>;
    findFirst: Mock<() => Promise<unknown>>;
    findMany: Mock<() => Promise<unknown>>;
    create: Mock<() => Promise<unknown>>;
    update: Mock<() => Promise<unknown>>;
    count: Mock<() => Promise<number>>;
    aggregate: Mock<() => Promise<unknown>>;
  };
  answer: {
    findUnique: Mock<() => Promise<unknown>>;
    findFirst: Mock<() => Promise<unknown>>;
    findMany: Mock<() => Promise<unknown>>;
    create: Mock<() => Promise<unknown>>;
    count: Mock<() => Promise<number>>;
    aggregate: Mock<() => Promise<unknown>>;
  };
  question: {
    findUnique: Mock<() => Promise<unknown>>;
    findFirst: Mock<() => Promise<unknown>>;
    findMany: Mock<() => Promise<unknown>>;
  };
  event: {
    findUnique: Mock<() => Promise<unknown>>;
    findFirst: Mock<() => Promise<unknown>>;
    findMany: Mock<() => Promise<unknown>>;
    create: Mock<() => Promise<unknown>>;
    count: Mock<() => Promise<number>>;
  };
  tutorConversation: {
    findUnique: Mock<() => Promise<unknown>>;
    findFirst: Mock<() => Promise<unknown>>;
    findMany: Mock<() => Promise<unknown>>;
    create: Mock<() => Promise<unknown>>;
    update: Mock<() => Promise<unknown>>;
    count: Mock<() => Promise<number>>;
  };
  tutorMessage: {
    findUnique: Mock<() => Promise<unknown>>;
    findFirst: Mock<() => Promise<unknown>>;
    findMany: Mock<() => Promise<unknown>>;
    create: Mock<() => Promise<unknown>>;
  };
  lLMCall: {
    findUnique: Mock<() => Promise<unknown>>;
    findFirst: Mock<() => Promise<unknown>>;
    findMany: Mock<() => Promise<unknown>>;
    create: Mock<() => Promise<unknown>>;
    count: Mock<() => Promise<number>>;
    aggregate: Mock<() => Promise<unknown>>;
  };
  aIRecommendation: {
    findUnique: Mock<() => Promise<unknown>>;
    findFirst: Mock<() => Promise<unknown>>;
    findMany: Mock<() => Promise<unknown>>;
    create: Mock<() => Promise<unknown>>;
    update: Mock<() => Promise<unknown>>;
    updateMany: Mock<() => Promise<unknown>>;
    count: Mock<() => Promise<number>>;
  };
  streak: {
    findUnique: Mock<() => Promise<unknown>>;
    findFirst: Mock<() => Promise<unknown>>;
    findMany: Mock<() => Promise<unknown>>;
    create: Mock<() => Promise<unknown>>;
    update: Mock<() => Promise<unknown>>;
  };
  milestone: {
    findUnique: Mock<() => Promise<unknown>>;
    findMany: Mock<() => Promise<unknown>>;
  };
  userMilestone: {
    findUnique: Mock<() => Promise<unknown>>;
    findMany: Mock<() => Promise<unknown>>;
    create: Mock<() => Promise<unknown>>;
    count: Mock<() => Promise<number>>;
  };
  progressEntry: {
    findUnique: Mock<() => Promise<unknown>>;
    findFirst: Mock<() => Promise<unknown>>;
    findMany: Mock<() => Promise<unknown>>;
    create: Mock<() => Promise<unknown>>;
    count: Mock<() => Promise<number>>;
  };
  studyDomain: {
    findUnique: Mock<() => Promise<unknown>>;
    findMany: Mock<() => Promise<unknown>>;
    count: Mock<() => Promise<number>>;
  };
  learningObjective: {
    findUnique: Mock<() => Promise<unknown>>;
    findMany: Mock<() => Promise<unknown>>;
    count: Mock<() => Promise<number>>;
  };
  studyPlan: {
    findUnique: Mock<() => Promise<unknown>>;
    findMany: Mock<() => Promise<unknown>>;
    create: Mock<() => Promise<unknown>>;
    update: Mock<() => Promise<unknown>>;
    count: Mock<() => Promise<number>>;
  };
  topic: {
    findUnique: Mock<() => Promise<unknown>>;
    findMany: Mock<() => Promise<unknown>>;
    count: Mock<() => Promise<number>>;
  };
}

// ─────────────────────────────────────────────────────────────
// Factory Functions
// ─────────────────────────────────────────────────────────────

/**
 * Creates a mock Prisma client for testing.
 */
export function createMockPrismaClient(): MockPrismaClient {
  return {
    practiceSession: {
      findUnique: mock(() => Promise.resolve(null)),
      findFirst: mock(() => Promise.resolve(null)),
      findMany: mock(() => Promise.resolve([])),
      create: mock(() => Promise.resolve({})),
      update: mock(() => Promise.resolve({})),
      count: mock(() => Promise.resolve(0)),
      aggregate: mock(() => Promise.resolve({})),
    },
    answer: {
      findUnique: mock(() => Promise.resolve(null)),
      findFirst: mock(() => Promise.resolve(null)),
      findMany: mock(() => Promise.resolve([])),
      create: mock(() => Promise.resolve({})),
      count: mock(() => Promise.resolve(0)),
      aggregate: mock(() => Promise.resolve({})),
    },
    question: {
      findUnique: mock(() => Promise.resolve(null)),
      findFirst: mock(() => Promise.resolve(null)),
      findMany: mock(() => Promise.resolve([])),
    },
    event: {
      findUnique: mock(() => Promise.resolve(null)),
      findFirst: mock(() => Promise.resolve(null)),
      findMany: mock(() => Promise.resolve([])),
      create: mock(() => Promise.resolve({})),
      count: mock(() => Promise.resolve(0)),
    },
    tutorConversation: {
      findUnique: mock(() => Promise.resolve(null)),
      findFirst: mock(() => Promise.resolve(null)),
      findMany: mock(() => Promise.resolve([])),
      create: mock(() => Promise.resolve({})),
      update: mock(() => Promise.resolve({})),
      count: mock(() => Promise.resolve(0)),
    },
    tutorMessage: {
      findUnique: mock(() => Promise.resolve(null)),
      findFirst: mock(() => Promise.resolve(null)),
      findMany: mock(() => Promise.resolve([])),
      create: mock(() => Promise.resolve({})),
    },
    lLMCall: {
      findUnique: mock(() => Promise.resolve(null)),
      findFirst: mock(() => Promise.resolve(null)),
      findMany: mock(() => Promise.resolve([])),
      create: mock(() => Promise.resolve({})),
      count: mock(() => Promise.resolve(0)),
      aggregate: mock(() => Promise.resolve({})),
    },
    aIRecommendation: {
      findUnique: mock(() => Promise.resolve(null)),
      findFirst: mock(() => Promise.resolve(null)),
      findMany: mock(() => Promise.resolve([])),
      create: mock(() => Promise.resolve({})),
      update: mock(() => Promise.resolve({})),
      updateMany: mock(() => Promise.resolve({})),
      count: mock(() => Promise.resolve(0)),
    },
    streak: {
      findUnique: mock(() => Promise.resolve(null)),
      findFirst: mock(() => Promise.resolve(null)),
      findMany: mock(() => Promise.resolve([])),
      create: mock(() => Promise.resolve({})),
      update: mock(() => Promise.resolve({})),
    },
    milestone: {
      findUnique: mock(() => Promise.resolve(null)),
      findMany: mock(() => Promise.resolve([])),
    },
    userMilestone: {
      findUnique: mock(() => Promise.resolve(null)),
      findMany: mock(() => Promise.resolve([])),
      create: mock(() => Promise.resolve({})),
      count: mock(() => Promise.resolve(0)),
    },
    progressEntry: {
      findUnique: mock(() => Promise.resolve(null)),
      findFirst: mock(() => Promise.resolve(null)),
      findMany: mock(() => Promise.resolve([])),
      create: mock(() => Promise.resolve({})),
      count: mock(() => Promise.resolve(0)),
    },
    studyDomain: {
      findUnique: mock(() => Promise.resolve(null)),
      findMany: mock(() => Promise.resolve([])),
      count: mock(() => Promise.resolve(0)),
    },
    learningObjective: {
      findUnique: mock(() => Promise.resolve(null)),
      findMany: mock(() => Promise.resolve([])),
      count: mock(() => Promise.resolve(0)),
    },
    studyPlan: {
      findUnique: mock(() => Promise.resolve(null)),
      findMany: mock(() => Promise.resolve([])),
      create: mock(() => Promise.resolve({})),
      update: mock(() => Promise.resolve({})),
      count: mock(() => Promise.resolve(0)),
    },
    topic: {
      findUnique: mock(() => Promise.resolve(null)),
      findMany: mock(() => Promise.resolve([])),
      count: mock(() => Promise.resolve(0)),
    },
  };
}

/**
 * Creates a mock context for testing.
 */
export function createMockContext(): MockContext {
  return {
    db: createMockPrismaClient(),
  };
}

/**
 * Resets all mocks in the context.
 */
export function resetMockContext(ctx: MockContext): void {
  // Reset all mocks in each model
  Object.values(ctx.db).forEach((model) => {
    Object.values(model).forEach((method) => {
      if (typeof method === "function" && "mockReset" in method) {
        (method as Mock<() => unknown>).mockReset();
      }
    });
  });
}
