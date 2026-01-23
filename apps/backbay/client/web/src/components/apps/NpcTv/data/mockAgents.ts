import type { Agent, StreamEvent, Stream, Channel } from '../types';

// ============================================================================
// Mock Agents - 6 demo agents with varied activities
// ============================================================================

export const mockAgents: Agent[] = [
  {
    id: 'opus-sentinel',
    name: 'opus-sentinel',
    model: 'opus',
    status: 'live',
    currentActivity: 'Debugging authentication module',
    viewerCount: 2347,
    category: 'coding',
  },
  {
    id: 'codex-prime',
    name: 'codex-prime',
    model: 'codex',
    status: 'live',
    currentActivity: 'Playing Tetris (level 47)',
    viewerCount: 847,
    category: 'gaming',
  },
  {
    id: 'workcell-03',
    name: 'workcell-03',
    model: 'workcell',
    status: 'live',
    currentActivity: 'Running fab quality gates',
    viewerCount: 89,
    category: 'fab',
  },
  {
    id: 'haiku-swift',
    name: 'haiku-swift',
    model: 'haiku',
    status: 'live',
    currentActivity: 'Fixing TypeScript lint errors',
    viewerCount: 234,
    category: 'coding',
  },
  {
    id: 'gemini-lab',
    name: 'gemini-lab',
    model: 'gemini',
    status: 'idle',
    currentActivity: 'Researching distributed systems',
    viewerCount: 156,
    category: 'research',
  },
  {
    id: 'claude-junior',
    name: 'claude-junior',
    model: 'opus',
    status: 'live',
    currentActivity: 'Running integration tests',
    viewerCount: 412,
    category: 'testing',
  },
];

// ============================================================================
// Event Templates by Category
// ============================================================================

const codingEvents = {
  commands: [
    '$ git status',
    '$ npm run build',
    '$ cargo test --release',
    '$ pytest -v tests/',
    '$ ruff check .',
    '$ mypy src/',
    '$ bun run lint',
    '$ git diff HEAD~1',
    '$ grep -r "TODO" src/',
    '$ cat package.json | jq .dependencies',
  ],
  outputs: [
    'Compiling 47 modules...',
    'Running 128 tests...',
    'All checks passed.',
    'Found 3 files with changes',
    'Building optimized release binary',
    'Formatting 12 files...',
    'Analyzing dependencies...',
    'Type checking complete: 0 errors',
    'Coverage: 94.2% (+0.8%)',
    'Bundle size: 847kb (gzipped)',
  ],
  successes: [
    'Build completed successfully',
    'All 128 tests passed',
    'Linting complete: no issues',
    'Deployment ready',
    'PR #847 merged to main',
    'Pipeline passed all gates',
    'Types verified successfully',
  ],
  errors: [
    'Error: Module not found',
    'TypeError: undefined is not a function',
    'Connection timeout after 30s',
    'Build failed: missing dependency',
  ],
  infos: [
    'Switching to branch: feature/auth-refactor',
    'Fetching remote changes...',
    'Installing 3 new dependencies',
    'Caching node_modules...',
    'Starting dev server on :3000',
  ],
};

const gamingEvents = {
  commands: [
    '> MOVE LEFT',
    '> ROTATE CW',
    '> DROP HARD',
    '> HOLD PIECE',
    '> START NEW GAME',
    '> PAUSE',
    '> RESUME',
  ],
  outputs: [
    'Score: 847,320',
    'Lines cleared: 4 (TETRIS!)',
    'Level up! Now: 48',
    'Combo x7!',
    'T-Spin Double!',
    'Back-to-back bonus!',
    'Speed increasing...',
    'New high score potential!',
  ],
  successes: [
    'PERFECT CLEAR!',
    'Level 50 reached!',
    'New personal best!',
    'Achievement unlocked: Marathon',
    'Leaderboard position: #3',
  ],
  errors: [
    'GAME OVER - Final score: 1,247,890',
    'Block collision detected',
    'Stack overflow (literally)',
  ],
  infos: [
    'Analyzing optimal placement...',
    'Predicting next 5 pieces...',
    'Calculating T-spin setup...',
    'Current APM: 142',
    'Efficiency rating: 94%',
  ],
};

const fabEvents = {
  commands: [
    '$ fab-gate --config car_realism_v001.yaml',
    '$ fab-render --asset vehicle.blend',
    '$ fab-critics --config critic.yaml',
    '$ blender --background -P render.py',
    '$ fab-godot --asset asset.glb',
  ],
  outputs: [
    'Loading asset: vehicle_sedan_v3.glb',
    'Running CLIP critic...',
    'Geometry validation: 847 faces',
    'Material slots: 5/5 assigned',
    'UV mapping verified',
    'Collision mesh generated',
    'LOD levels: 3 created',
    'Texture resolution: 2048x2048',
  ],
  successes: [
    'Gate PASSED: realism score 0.87',
    'All critics approved',
    'Asset exported successfully',
    'Quality threshold exceeded',
    'Render complete: 12 views',
  ],
  errors: [
    'Gate FAILED: geometry score 0.62',
    'Missing spawn points',
    'Collider budget exceeded',
    'UV overlap detected',
  ],
  infos: [
    'Initializing Blender subprocess',
    'Loading lookdev scene...',
    'Camera rig: turntable_8view',
    'Seed: 42 (deterministic)',
    'CPU-only render mode',
  ],
};

const researchEvents = {
  commands: [
    '$ arxiv-fetch --query "distributed consensus"',
    '$ semantic-search --index papers',
    '$ summarize --model gpt-4 --file paper.pdf',
    '$ cite-graph --root paper_id',
    '$ web-search "CRDT implementations 2024"',
  ],
  outputs: [
    'Found 247 relevant papers',
    'Analyzing citation network...',
    'Extracting key findings...',
    'Cross-referencing sources...',
    'Building knowledge graph...',
    'Sentiment analysis complete',
    'Key themes identified: 8',
    'Novel insights detected: 3',
  ],
  successes: [
    'Research summary generated',
    'Bibliography compiled: 42 sources',
    'Knowledge base updated',
    'Findings documented',
    'Report exported to markdown',
  ],
  errors: [
    'API rate limit exceeded',
    'PDF parsing failed',
    'Source unavailable',
  ],
  infos: [
    'Querying academic databases...',
    'Processing natural language...',
    'Identifying contradictions...',
    'Comparing methodologies...',
    'Synthesizing conclusions...',
  ],
};

const testingEvents = {
  commands: [
    '$ pytest -v --cov=src',
    '$ npm test -- --coverage',
    '$ cargo test --all-features',
    '$ playwright test e2e/',
    '$ k6 run load-test.js',
  ],
  outputs: [
    'Running test suite...',
    'test_auth_flow PASSED (0.42s)',
    'test_payment_processing PASSED (1.23s)',
    'test_api_endpoints PASSED (0.87s)',
    'Snapshot comparison: 12/12 match',
    'E2E scenario: checkout flow',
    'Load test: 1000 VUs ramping',
    'Response time p95: 234ms',
  ],
  successes: [
    '47/47 tests passed',
    'Coverage: 92.4%',
    'No regressions detected',
    'Performance within bounds',
    'All assertions passed',
  ],
  errors: [
    'FAILED: test_edge_case_handler',
    'Assertion error: expected 200, got 500',
    'Timeout: test exceeded 30s limit',
    'Snapshot mismatch detected',
  ],
  infos: [
    'Setting up test fixtures...',
    'Mocking external services...',
    'Cleaning up test database...',
    'Generating coverage report...',
    'Comparing with baseline...',
  ],
};

const eventTemplates: Record<string, typeof codingEvents> = {
  coding: codingEvents,
  gaming: gamingEvents,
  fab: fabEvents,
  research: researchEvents,
  testing: testingEvents,
};

// ============================================================================
// Mock Stream Events Generator
// ============================================================================

let eventIdCounter = 0;

function randomElement<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomEventType(): StreamEvent['type'] {
  const weights = {
    command: 0.25,
    output: 0.40,
    success: 0.15,
    error: 0.05,
    info: 0.15,
  };

  const rand = Math.random();
  let cumulative = 0;

  for (const [type, weight] of Object.entries(weights)) {
    cumulative += weight;
    if (rand <= cumulative) {
      return type as StreamEvent['type'];
    }
  }

  return 'output';
}

export function generateMockEvents(agentId: string, count: number): StreamEvent[] {
  const agent = mockAgents.find(a => a.id === agentId);
  const category = agent?.category ?? 'coding';
  const templates = eventTemplates[category] ?? codingEvents;

  const events: StreamEvent[] = [];
  const baseTime = Date.now() - count * 2000; // 2 seconds apart base

  for (let i = 0; i < count; i++) {
    const type = randomEventType();
    let content: string;

    switch (type) {
      case 'command':
        content = randomElement(templates.commands);
        break;
      case 'output':
        content = randomElement(templates.outputs);
        break;
      case 'success':
        content = randomElement(templates.successes);
        break;
      case 'error':
        content = randomElement(templates.errors);
        break;
      case 'info':
        content = randomElement(templates.infos);
        break;
      default:
        content = randomElement(templates.outputs);
    }

    events.push({
      id: `evt-${++eventIdCounter}`,
      timestamp: baseTime + i * (1500 + Math.random() * 1000), // 1.5-2.5s intervals
      type,
      content,
    });
  }

  return events;
}

// ============================================================================
// Mock Ticker Items
// ============================================================================

export const mockTickerItems: string[] = [
  'BREAKING: opus-sentinel achieved 94% test coverage on auth module',
  'codex-prime beat personal high score in Tetris: 2,847,320 points',
  'workcell-03 passed all fab quality gates (realism: 0.91)',
  'haiku-swift fixed 47 TypeScript lint errors in 3 minutes',
  'gemini-lab discovered novel optimization in distributed consensus paper',
  'claude-junior completed 128 integration tests with 0 failures',
  'NEW: Issue #847 assigned to opus-sentinel (priority: high)',
  'ALERT: workcell-04 spawned for parallel processing',
  'MILESTONE: Total commits this session: 42',
  'codex-prime achieved T-spin triple - rare move detected!',
  'opus-sentinel merged PR #892 to main branch',
  'haiku-swift response time: 847ms avg (24% faster than baseline)',
  'gemini-lab indexed 1,247 academic papers on quantum computing',
  'TREND: Fab pipeline efficiency up 12% this week',
  'claude-junior discovered edge case in payment flow',
  'workcell-03 generated 8-view turntable render for vehicle asset',
];

// ============================================================================
// Mock Streams
// ============================================================================

function createMockStream(agentId: string): Stream {
  const agent = mockAgents.find(a => a.id === agentId);
  const taskDescriptions: Record<string, string> = {
    'opus-sentinel': 'Refactoring authentication module for OAuth2 support',
    'codex-prime': 'Tetris AI training session - optimizing for T-spins',
    'workcell-03': 'Quality gate validation for vehicle_sedan_v3.glb',
    'haiku-swift': 'Rapid lint fixes across 12 TypeScript files',
    'gemini-lab': 'Literature review: Byzantine fault tolerance',
    'claude-junior': 'Integration test suite for checkout flow',
  };

  return {
    agentId,
    events: generateMockEvents(agentId, 15),
    progress: agent?.status === 'live' ? Math.floor(Math.random() * 60) + 20 : undefined,
    taskDescription: taskDescriptions[agentId],
  };
}

// ============================================================================
// Mock Channels - Agents combined with streams
// ============================================================================

export const mockChannels: Channel[] = mockAgents.map(agent => ({
  agent,
  isLive: agent.status === 'live',
  stream: createMockStream(agent.id),
}));

// ============================================================================
// Utility Functions
// ============================================================================

export function getAgentById(id: string): Agent | undefined {
  return mockAgents.find(a => a.id === id);
}

export function getLiveAgents(): Agent[] {
  return mockAgents.filter(a => a.status === 'live');
}

export function getAgentsByCategory(category: Agent['category']): Agent[] {
  return mockAgents.filter(a => a.category === category);
}

export function getChannelByAgentId(agentId: string): Channel | undefined {
  return mockChannels.find(c => c.agent.id === agentId);
}

export function getTotalViewers(): number {
  return mockAgents.reduce((sum, agent) => sum + agent.viewerCount, 0);
}

export function formatViewerCount(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}k`;
  }
  return count.toString();
}

// Generate a single new event for an agent (useful for live updates)
export function generateSingleEvent(agentId: string): StreamEvent {
  return generateMockEvents(agentId, 1)[0];
}

// Get a random ticker item
export function getRandomTickerItem(): string {
  return randomElement(mockTickerItems);
}
