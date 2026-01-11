/**
 * Type definitions for Glia Coach ChatGPT widget.
 * Mirrors the server schemas.
 */

// =============================================================================
// Common Types
// =============================================================================

export interface WeakConcept {
  tag: string;
  score: number;
  evidence: string;
}

export interface CallToAction {
  label: string;
  action: string;
  args: Record<string, unknown>;
}

export interface MissionStep {
  label: string;
  min: number;
  kind: 'drill' | 'review' | 'reflect';
}

export interface MissionProposal {
  id: string;
  title: string;
  durationMin: number;
  steps: MissionStep[];
  whyThis: string;
}

export interface MistakeCluster {
  id: string;
  title: string;
  count: number;
  summary: string;
}

export interface SampleCard {
  cardId: string;
  question: string;
  answer: string;
  lastMistakeAt: string;
}

// =============================================================================
// Tool Outputs
// =============================================================================

export interface ProgressStats {
  reviews: number;
  minutes: number;
  streakDays: number;
}

export interface ProgressSummaryOutput {
  headline: string;
  stats: ProgressStats;
  weakest: WeakConcept[];
  recommendedNext: CallToAction[];
}

export interface ProgressSummaryMeta {
  chartData: Array<{ date: string; reviews: number; minutes: number }>;
  scoreDistribution: Record<string, number>;
  allTags: string[];
}

export interface MistakeClustersOutput {
  clusters: MistakeCluster[];
}

export interface MistakeClustersMeta {
  sampleCards: Record<string, SampleCard[]>;
}

export interface MissionProposalsOutput {
  proposals: MissionProposal[];
}

export interface MissionProposalsMeta {
  userContext: {
    lastSession?: string;
    currentStreak?: number;
    energyEstimate?: string;
  };
}

export interface CommitMissionOutput {
  runId: string;
  startedAt: number;
}

export interface ConceptGraphOutput {
  summary: string;
  nodeCount: number;
  edgeCount: number;
  strongestConcept: string;
  weakestConcept: string;
}

export interface GraphNode {
  id: string;
  label: string;
  score: number;
  reviewCount: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  weight: number;
}

export interface ConceptGraphMeta {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

// =============================================================================
// Tool Response Wrapper
// =============================================================================

export interface ToolResponse<T, M = unknown> {
  structuredContent: T;
  _meta?: M;
  _ui?: {
    template: string;
    viewport: 'inline' | 'fullscreen';
  };
}

// =============================================================================
// Widget State
// =============================================================================

export interface WidgetState {
  selectedTimeframe?: 'today' | '7d' | '30d';
  lastFocusTags?: string[];
  selectedProposalId?: string;
}

// =============================================================================
// OpenAI Window API Types
// =============================================================================

export interface OpenAIWindowAPI {
  /**
   * Call an MCP tool from the widget.
   */
  callTool: (
    toolName: string,
    args: Record<string, unknown>
  ) => Promise<ToolResponse<unknown>>;

  /**
   * Get the tool output that triggered this widget render.
   */
  toolOutput: () => ToolResponse<unknown> | null;

  /**
   * Get widget-only metadata from the tool response.
   */
  toolResponseMetadata: () => unknown | null;

  /**
   * Get/set persistent widget state.
   */
  getWidgetState: () => WidgetState | null;
  setWidgetState: (state: WidgetState) => void;

  /**
   * Send a follow-up message to the chat.
   */
  sendFollowUpMessage: (options: { prompt: string }) => void;
}

declare global {
  interface Window {
    openai?: OpenAIWindowAPI;
  }
}
