/**
 * Re-export API types from @backbay/contract for backward compatibility.
 * Prefer importing directly from @backbay/contract in new code.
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
  // Content (renamed in @backbay/contract)
  ContentDomain as Domain,
  Topic,
  Objective,
  Question,
  QuestionType,
  QuestionDifficulty,
  Resource,
  ResourceType,
  // Practice (renamed in @backbay/contract)
  PracticeSessionStatus as SessionStatus,
  PracticeSession,
  Answer,
  PracticeEvent,
  PracticeEventType as EventType,
  StartSessionRequest,
  SubmitAnswerRequest,
  // Agent / Conversation
  Conversation,
  ConversationIntent,
  ConversationMode,
  ConversationStatus,
  ConversationMessage as Message,
  MessageRole,
  ConversationRecommendation as Recommendation,
  OriginRecommendationType as RecommendationType,
  RecommendationStatus,
  // System
  HealthResponse,
  HealthStatus,
} from "@backbay/contract";

/**
 * UI-specific quest type (not from API).
 */
export interface Quest {
  title: string;
  domain: string;
  duration: string;
  difficulty: "E" | "M" | "H";
}
