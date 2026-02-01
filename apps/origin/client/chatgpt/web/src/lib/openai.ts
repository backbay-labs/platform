/**
 * Utilities for interacting with ChatGPT's window.openai API.
 * Provides type-safe wrappers and mock implementations for development.
 */

import type {
  OpenAIWindowAPI,
  ToolResponse,
  WidgetState,
  ProgressSummaryOutput,
  ProgressSummaryMeta,
  MistakeClustersOutput,
  MistakeClustersMeta,
  MissionProposalsOutput,
  MissionProposalsMeta,
} from '../types';

// =============================================================================
// Mock Data for Development
// =============================================================================

const MOCK_PROGRESS_RESPONSE: ToolResponse<ProgressSummaryOutput, ProgressSummaryMeta> = {
  structuredContent: {
    headline: '🔥 Strong week! 156 reviews across cardiology, nephrology, neurology.',
    stats: {
      reviews: 156,
      minutes: 89,
      streakDays: 12,
    },
    weakest: [
      { tag: 'nephrology', score: 0.42, evidence: 'Missed 4 of last 6 reviews' },
      { tag: 'cardiology', score: 0.55, evidence: 'Average recall time 2x baseline' },
      { tag: 'pharmacology', score: 0.61, evidence: '3 consecutive lapses this week' },
    ],
    recommendedNext: [
      { label: 'Drill nephrology', action: 'create_mission', args: { focusTags: ['nephrology'], timeBudgetMin: 15 } },
      { label: 'Quick Review (10 min)', action: 'create_mission', args: { timeBudgetMin: 10, mood: 'chill' } },
      { label: 'Deep Focus Session', action: 'create_mission', args: { focusTags: ['nephrology', 'cardiology'], timeBudgetMin: 45 } },
    ],
  },
  _meta: {
    chartData: [
      { date: '2024-12-15', reviews: 25, minutes: 18 },
      { date: '2024-12-14', reviews: 32, minutes: 22 },
      { date: '2024-12-13', reviews: 18, minutes: 12 },
      { date: '2024-12-12', reviews: 28, minutes: 20 },
      { date: '2024-12-11', reviews: 22, minutes: 15 },
      { date: '2024-12-10', reviews: 31, minutes: 22 },
    ],
    scoreDistribution: { '0-20': 5, '20-40': 12, '40-60': 25, '60-80': 35, '80-100': 23 },
    allTags: ['cardiology', 'nephrology', 'pharmacology', 'neurology', 'pulmonology'],
  },
  _ui: {
    template: '/progress-lens',
    viewport: 'inline',
  },
};

const MOCK_MISTAKES_RESPONSE: ToolResponse<MistakeClustersOutput, MistakeClustersMeta> = {
  structuredContent: {
    clusters: [
      { id: 'cluster_0', title: 'Electrolyte Imbalances', count: 12, summary: 'Mixing up hyper/hypo symptoms' },
      { id: 'cluster_1', title: 'Drug Interactions', count: 8, summary: 'Confusion between similar medication interactions' },
      { id: 'cluster_2', title: 'Cardiac Rhythms', count: 6, summary: 'ECG pattern recognition errors' },
    ],
  },
  _meta: {
    sampleCards: {
      cluster_0: [
        { cardId: 'card_1', question: 'What are symptoms of hyperkalemia?', answer: 'Muscle weakness, cardiac arrhythmias...', lastMistakeAt: '2024-12-14T10:30:00Z' },
      ],
    },
  },
  _ui: {
    template: '/mistake-museum',
    viewport: 'inline',
  },
};

const MOCK_PROPOSALS_RESPONSE: ToolResponse<MissionProposalsOutput, MissionProposalsMeta> = {
  structuredContent: {
    proposals: [
      {
        id: 'prop_abc123',
        title: 'Balanced Review',
        durationMin: 25,
        steps: [
          { label: 'Warm-up: Easy cards', min: 5, kind: 'review' },
          { label: 'Focus: nephrology', min: 15, kind: 'drill' },
          { label: 'Cool-down reflection', min: 5, kind: 'reflect' },
        ],
        whyThis: 'Covers your weakest area with proper warm-up and reflection.',
      },
      {
        id: 'prop_def456',
        title: 'Quick Hits',
        durationMin: 12,
        steps: [
          { label: 'Speed review: mixed', min: 10, kind: 'review' },
          { label: 'Quick wins', min: 2, kind: 'reflect' },
        ],
        whyThis: 'Low-pressure review to maintain momentum.',
      },
      {
        id: 'prop_ghi789',
        title: 'Intensive Drill',
        durationMin: 30,
        steps: [
          { label: 'Deep drill: nephrology', min: 12, kind: 'drill' },
          { label: 'Challenge: cardiology', min: 12, kind: 'drill' },
          { label: 'Pattern analysis', min: 6, kind: 'reflect' },
        ],
        whyThis: 'High-intensity focus on your problem areas. No fluff.',
      },
    ],
  },
  _meta: {
    userContext: {
      lastSession: '2024-12-14T18:00:00Z',
      currentStreak: 12,
      energyEstimate: 'locked_in',
    },
  },
  _ui: {
    template: '/mission-proposals',
    viewport: 'inline',
  },
};

// =============================================================================
// Mock Implementation
// =============================================================================

let mockWidgetState: WidgetState = {};
let currentMockResponse: ToolResponse<unknown> | null = null;

const mockOpenAI: OpenAIWindowAPI = {
  callTool: async (toolName: string, args: Record<string, unknown>) => {
    console.log('[Mock OpenAI] callTool:', toolName, args);
    
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 500));

    if (toolName === 'glia.get_progress_summary') {
      currentMockResponse = MOCK_PROGRESS_RESPONSE;
      return MOCK_PROGRESS_RESPONSE;
    }
    if (toolName === 'glia.list_mistake_clusters') {
      currentMockResponse = MOCK_MISTAKES_RESPONSE;
      return MOCK_MISTAKES_RESPONSE;
    }
    if (toolName === 'glia.create_mission_proposals') {
      currentMockResponse = MOCK_PROPOSALS_RESPONSE;
      return MOCK_PROPOSALS_RESPONSE;
    }
    if (toolName === 'glia.commit_mission') {
      const response: ToolResponse<{ runId: string; startedAt: number }> = {
        structuredContent: {
          runId: `run_${Date.now()}`,
          startedAt: Math.floor(Date.now() / 1000),
        },
        _meta: {
          proposal: MOCK_PROPOSALS_RESPONSE.structuredContent.proposals.find(
            p => p.id === args.proposalId
          ),
        },
        _ui: {
          template: '/mission-run',
          viewport: 'fullscreen',
        },
      };
      currentMockResponse = response;
      return response;
    }

    return {
      structuredContent: { error: 'UNKNOWN_TOOL', message: `Unknown tool: ${toolName}` },
    };
  },

  toolOutput: () => currentMockResponse,

  toolResponseMetadata: () => currentMockResponse?._meta ?? null,

  getWidgetState: () => mockWidgetState,

  setWidgetState: (state: WidgetState) => {
    mockWidgetState = { ...mockWidgetState, ...state };
    console.log('[Mock OpenAI] setWidgetState:', mockWidgetState);
  },

  sendFollowUpMessage: ({ prompt }: { prompt: string }) => {
    console.log('[Mock OpenAI] sendFollowUpMessage:', prompt);
    alert(`[Dev] Follow-up message sent: "${prompt}"`);
  },
};

// =============================================================================
// Public API
// =============================================================================

/**
 * Check if running inside ChatGPT iframe.
 */
export function isInChatGPT(): boolean {
  return typeof window !== 'undefined' && window.openai !== undefined;
}

/**
 * Get the OpenAI API, falling back to mock for development.
 */
export function getOpenAI(): OpenAIWindowAPI {
  if (isInChatGPT() && window.openai) {
    return window.openai;
  }
  console.log('[Glia Coach] Running in dev mode with mock OpenAI API');
  return mockOpenAI;
}

/**
 * Call an MCP tool with type safety.
 */
export async function callTool<T, M = unknown>(
  toolName: string,
  args: Record<string, unknown>
): Promise<ToolResponse<T, M>> {
  const api = getOpenAI();
  const response = await api.callTool(toolName, args);
  return response as ToolResponse<T, M>;
}

/**
 * Get persistent widget state.
 */
export function getWidgetState(): WidgetState {
  return getOpenAI().getWidgetState() ?? {};
}

/**
 * Update persistent widget state.
 */
export function setWidgetState(state: Partial<WidgetState>): void {
  const current = getWidgetState();
  getOpenAI().setWidgetState({ ...current, ...state });
}

/**
 * Send a follow-up message to the chat.
 */
export function sendFollowUpMessage(prompt: string): void {
  getOpenAI().sendFollowUpMessage({ prompt });
}

/**
 * Set mock response for development testing.
 */
export function setMockResponse(response: ToolResponse<unknown>): void {
  currentMockResponse = response;
}
