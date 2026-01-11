/**
 * Re-export API types from @oos/contract for backward compatibility.
 * Prefer importing directly from @oos/contract in new code.
 */
export type {
  // Common
  PaginatedResponse,
  // Mission
  MissionStatus,
  MissionMode,
  MissionSeason,
  MissionSummary,
  // Progress
  ProgressSummary,
  ProgressOverview,
  DomainProgress,
  ObjectiveProgress,
  MasteryLevel,
  StreakInfo,
  StreaksResponse,
  Milestone,
  // Content
  Domain,
  Topic,
  Objective,
  Question,
  QuestionType,
  QuestionDifficulty,
  Resource,
  ResourceType,
  // Practice
  SessionStatus,
  PracticeSession,
  Answer,
  PracticeEvent,
  EventType,
  StartSessionRequest,
  SubmitAnswerRequest,
  // Agent
  Conversation,
  ConversationIntent,
  ConversationMode,
  ConversationStatus,
  Message,
  MessageRole,
  Recommendation,
  RecommendationType,
  RecommendationStatus,
  // System
  HealthResponse,
  HealthStatus,
} from "@oos/contract";

/**
 * UI-specific quest type (not from API).
 */
export interface Quest {
  title: string;
  domain: string;
  duration: string;
  difficulty: "E" | "M" | "H";
}
