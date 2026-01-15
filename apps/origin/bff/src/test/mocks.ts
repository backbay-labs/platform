/**
 * Test mocks and utilities for Bun test runner.
 * Provides mock data factories for testing.
 */

// ─────────────────────────────────────────────────────────────
// Mock Data Factories
// ─────────────────────────────────────────────────────────────

export function createMockUser(overrides: Partial<MockUser> = {}): MockUser {
  return {
    id: "user-123",
    email: "test@example.com",
    firstName: "Test",
    lastName: "User",
    createdAt: new Date("2024-01-01"),
    updatedAt: new Date("2024-01-01"),
    timezone: "America/New_York",
    preferences: {},
    ...overrides,
  };
}

export function createMockSession(
  overrides: Partial<MockPracticeSession> = {}
): MockPracticeSession {
  return {
    id: "session-123",
    userId: "user-123",
    studyPlanId: null,
    missionItemId: null,
    scheduledBlockId: null,
    startTime: new Date(),
    endTime: null,
    duration: null,
    score: null,
    status: "in_progress",
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

export function createMockQuestion(
  overrides: Partial<MockQuestion> = {}
): MockQuestion {
  return {
    id: "question-123",
    objectiveId: "objective-123",
    type: "MULTIPLE_CHOICE",
    question: "What is the capital of France?",
    options: ["Paris", "London", "Berlin", "Madrid"],
    correctAnswer: "Paris",
    explanation: "Paris is the capital of France.",
    difficulty: "MEDIUM",
    tags: ["geography"],
    createdAt: new Date(),
    updatedAt: new Date(),
    sourceType: null,
    authorUserId: null,
    objective: {
      id: "objective-123",
      title: "European Capitals",
      domainId: "domain-123",
    },
    ...overrides,
  };
}

export function createMockAnswer(
  overrides: Partial<MockAnswer> = {}
): MockAnswer {
  return {
    id: "answer-123",
    sessionId: "session-123",
    questionId: "question-123",
    userAnswer: "Paris",
    isCorrect: true,
    timeSpent: 30,
    hintsUsed: 0,
    createdAt: new Date(),
    ...overrides,
  };
}

export function createMockEvent(overrides: Partial<MockEvent> = {}): MockEvent {
  return {
    id: "event-123",
    userId: "user-123",
    type: "SESSION_STARTED",
    occurredAt: new Date(),
    metadata: {},
    practiceSessionId: null,
    studyPlanId: null,
    missionItemId: null,
    questionId: null,
    conversationId: null,
    createdAt: new Date(),
    ...overrides,
  };
}

export function createMockConversation(
  overrides: Partial<MockConversation> = {}
): MockConversation {
  return {
    id: "conversation-123",
    userId: "user-123",
    sessionId: null,
    title: "Test Conversation",
    status: "active",
    intent: "GENERAL",
    mode: null,
    topicId: null,
    objectiveId: null,
    studyPlanId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    messages: [],
    llmCalls: [],
    recommendations: [],
    ...overrides,
  };
}

export function createMockMessage(
  overrides: Partial<MockMessage> = {}
): MockMessage {
  return {
    id: "message-123",
    conversationId: "conversation-123",
    role: "user",
    content: "Hello, I need help with studying.",
    metadata: null,
    createdAt: new Date(),
    ...overrides,
  };
}

export function createMockLLMCall(
  overrides: Partial<MockLLMCall> = {}
): MockLLMCall {
  return {
    id: "llmcall-123",
    userId: "user-123",
    conversationId: "conversation-123",
    messageId: "message-123",
    modelName: "gpt-4",
    promptType: "TUTOR",
    inputTokens: 100,
    outputTokens: 200,
    totalTokens: 300,
    latencyMs: 500,
    toolInvocations: [],
    createdAt: new Date(),
    ...overrides,
  };
}

export function createMockRecommendation(
  overrides: Partial<MockRecommendation> = {}
): MockRecommendation {
  return {
    id: "recommendation-123",
    userId: "user-123",
    conversationId: null,
    type: "ADD_MISSION_ITEM",
    payload: { title: "Study chapter 5" },
    status: "PENDING",
    studyPlanId: null,
    missionItemId: null,
    topicId: null,
    objectiveId: null,
    createdAt: new Date(),
    resolvedAt: null,
    ...overrides,
  };
}

export function createMockStreak(
  overrides: Partial<MockStreak> = {}
): MockStreak {
  return {
    id: "streak-123",
    userId: "user-123",
    metric: "DAILY_STUDY",
    currentLength: 5,
    bestLength: 10,
    isActive: true,
    startedAt: new Date(),
    lastUpdatedAt: new Date(),
    endedAt: null,
    createdAt: new Date(),
    ...overrides,
  };
}

export function createMockMilestone(
  overrides: Partial<MockMilestone> = {}
): MockMilestone {
  return {
    id: "milestone-123",
    name: "first_question",
    description: "Answer your first question",
    criteria: { totalQuestions: 1 },
    icon: "🎉",
    createdAt: new Date(),
    ...overrides,
  };
}

export function createMockDomain(
  overrides: Partial<MockDomain> = {}
): MockDomain {
  return {
    id: "domain-123",
    name: "Cardiology",
    description: "Study of the heart",
    color: "#ff0000",
    icon: "heart",
    isArchived: false,
    archivedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

export function createMockObjective(
  overrides: Partial<MockObjective> = {}
): MockObjective {
  return {
    id: "objective-123",
    title: "Understand cardiac physiology",
    description: "Learn the basics of heart function",
    domainId: "domain-123",
    topicId: null,
    bloomLevel: "UNDERSTAND",
    isArchived: false,
    archivedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

export interface MockUser {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  timezone: string | null;
  preferences: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MockPracticeSession {
  id: string;
  userId: string;
  studyPlanId: string | null;
  missionItemId: string | null;
  scheduledBlockId: string | null;
  startTime: Date;
  endTime: Date | null;
  duration: number | null;
  score: number | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface MockQuestion {
  id: string;
  objectiveId: string;
  type: string;
  question: string;
  options: string[] | null;
  correctAnswer: string | null;
  explanation: string | null;
  difficulty: string;
  tags: string[];
  sourceType: string | null;
  authorUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
  objective?: {
    id: string;
    title: string;
    domainId: string;
  };
}

export interface MockAnswer {
  id: string;
  sessionId: string;
  questionId: string;
  userAnswer: string;
  isCorrect: boolean;
  timeSpent: number;
  hintsUsed: number;
  createdAt: Date;
}

export interface MockEvent {
  id: string;
  userId: string;
  type: string;
  occurredAt: Date;
  metadata: Record<string, unknown> | null;
  practiceSessionId: string | null;
  studyPlanId: string | null;
  missionItemId: string | null;
  questionId: string | null;
  conversationId: string | null;
  createdAt: Date;
}

export interface MockConversation {
  id: string;
  userId: string;
  sessionId: string | null;
  title: string | null;
  status: string;
  intent: string | null;
  mode: string | null;
  topicId: string | null;
  objectiveId: string | null;
  studyPlanId: string | null;
  createdAt: Date;
  updatedAt: Date;
  messages: MockMessage[];
  llmCalls: MockLLMCall[];
  recommendations: MockRecommendation[];
}

export interface MockMessage {
  id: string;
  conversationId: string;
  role: string;
  content: string;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

export interface MockLLMCall {
  id: string;
  userId: string;
  conversationId: string | null;
  messageId: string | null;
  modelName: string;
  promptType: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  latencyMs: number;
  toolInvocations: unknown[] | null;
  createdAt: Date;
}

export interface MockRecommendation {
  id: string;
  userId: string;
  conversationId: string | null;
  type: string;
  payload: Record<string, unknown>;
  status: string;
  studyPlanId: string | null;
  missionItemId: string | null;
  topicId: string | null;
  objectiveId: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
}

export interface MockStreak {
  id: string;
  userId: string;
  metric: string;
  currentLength: number;
  bestLength: number;
  isActive: boolean;
  startedAt: Date;
  lastUpdatedAt: Date;
  endedAt: Date | null;
  createdAt: Date;
}

export interface MockMilestone {
  id: string;
  name: string;
  description: string | null;
  criteria: Record<string, unknown>;
  icon: string | null;
  createdAt: Date;
}

export interface MockDomain {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  icon: string | null;
  isArchived: boolean;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MockObjective {
  id: string;
  title: string;
  description: string | null;
  domainId: string;
  topicId: string | null;
  bloomLevel: string | null;
  isArchived: boolean;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
