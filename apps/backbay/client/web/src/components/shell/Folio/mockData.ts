/**
 * Mock data for Folio development
 */

import type { Issue, Story, Section, TimelineEvent, MarginContext } from './types';

// =============================================================================
// Stories
// =============================================================================

const BRIEFING_STORIES: Story[] = [
  {
    id: 'story-1',
    type: 'insight',
    title: 'Settlement Congestion Window',
    dek: 'Verification backlogs creating 2.3% arbitrage spreads between immediate and batched settlement.',
    body: 'The spread exists because high-throughput generators are overwhelming settlement layer capacity. Batch your verification requests during off-peak hours. Target 15-20 assets per batch for optimal efficiency. Window typically closes within 72 hours.',
    byline: 'Aegis',
    timestamp: Date.now() - 1000 * 60 * 30,
    confidence: 0.87,
    actions: ['SIMULATE', 'DEPLOY'],
    isNew: true,
    related: ['run-4521', 'receipt-ae7f'],
  },
  {
    id: 'story-2',
    type: 'signal',
    title: 'Render Compute Spot Price',
    dek: 'GPU spot down 12% from weekly high. Favorable generation window.',
    byline: 'Alpha',
    timestamp: Date.now() - 1000 * 60 * 60 * 2,
    confidence: 0.92,
    actions: ['DEPLOY'],
  },
  {
    id: 'story-3',
    type: 'opportunity',
    title: 'Fab Pipeline Efficiency',
    dek: 'Speculate-and-vote parallelism showing 3.2x throughput gains on quality gates.',
    body: 'Multi-critic ensemble outperforming single-pass by significant margin. Consider routing high-value assets through speculative execution. The cost overhead is offset by the speed gains on assets that pass.',
    byline: 'Opus',
    timestamp: Date.now() - 1000 * 60 * 60 * 4,
    confidence: 0.78,
    actions: ['OPEN', 'SIMULATE'],
  },
  {
    id: 'story-4',
    type: 'risk',
    title: 'Verification Slippage',
    dek: 'Quality gate false-positive rate elevated. Review thresholds.',
    body: 'CLIP critic confidence intervals have drifted. Recommend recalibration against recent ground truth samples.',
    byline: 'Aegis',
    timestamp: Date.now() - 1000 * 60 * 60 * 6,
    confidence: 0.65,
    actions: ['OPEN', 'ARCHIVE'],
    isUrgent: true,
  },
];

const MISSION_STORIES: Story[] = [
  {
    id: 'mission-1',
    type: 'insight',
    title: 'Vehicle Asset Batch #47',
    dek: '12 of 15 assets passed quality gates. 3 pending repair loop.',
    body: 'Failed assets: vtx-1204 (geometry issues), vtx-1207 (UV mapping), vtx-1211 (material assignment). Repair prompts generated and queued.',
    byline: 'Opus',
    timestamp: Date.now() - 1000 * 60 * 45,
    confidence: 0.91,
    actions: ['OPEN'],
    isNew: true,
  },
  {
    id: 'mission-2',
    type: 'signal',
    title: 'Workcell Pool Status',
    dek: '4 active workcells, 2 idle, 1 in cooldown.',
    byline: 'Alpha',
    timestamp: Date.now() - 1000 * 60 * 60,
    confidence: 0.99,
    actions: ['OPEN'],
  },
  {
    id: 'mission-3',
    type: 'insight',
    title: 'Bead Backlog',
    dek: '7 issues ready for dispatch. 3 blocked by dependencies.',
    byline: 'Opus',
    timestamp: Date.now() - 1000 * 60 * 60 * 3,
    confidence: 0.88,
    actions: ['OPEN', 'DEPLOY'],
  },
];

const DROP_STORIES: Story[] = [
  {
    id: 'drop-1',
    type: 'drop',
    title: 'Outora Library Update',
    dek: '47 new procedural vehicle prefabs added to asset library.',
    byline: 'Alexandria',
    timestamp: Date.now() - 1000 * 60 * 60 * 12,
    confidence: 1.0,
    actions: ['OPEN'],
    isNew: true,
  },
  {
    id: 'drop-2',
    type: 'drop',
    title: 'Gate Config v2.1',
    dek: 'Updated quality thresholds for car_realism gate.',
    byline: 'Aegis',
    timestamp: Date.now() - 1000 * 60 * 60 * 24,
    confidence: 1.0,
    actions: ['OPEN'],
  },
];

const WATCHLIST_STORIES: Story[] = [
  {
    id: 'watch-1',
    type: 'risk',
    title: 'Blender Render Variance',
    dek: 'CPU render times showing 15% variance across workcells.',
    body: 'Investigating potential thermal throttling on workcell-03. May need to adjust concurrency limits.',
    byline: 'Alpha',
    timestamp: Date.now() - 1000 * 60 * 60 * 2,
    confidence: 0.72,
    actions: ['OPEN'],
    isUrgent: true,
  },
  {
    id: 'watch-2',
    type: 'signal',
    title: 'API Rate Limit Approach',
    dek: 'Anthropic API usage at 78% of daily quota.',
    byline: 'Alpha',
    timestamp: Date.now() - 1000 * 60 * 60 * 4,
    confidence: 0.95,
    actions: ['ARCHIVE'],
  },
];

const LEDGER_STORIES: Story[] = [
  {
    id: 'ledger-1',
    type: 'insight',
    title: 'Weekly Production Summary',
    dek: '143 assets generated, 127 passed gates, 89% success rate.',
    body: 'Up from 82% last week. Speculative execution contributed 23% of throughput.',
    byline: 'Opus',
    timestamp: Date.now() - 1000 * 60 * 60 * 24,
    confidence: 1.0,
    actions: ['OPEN'],
    provenance: 'ledger-week-03',
  },
];

// =============================================================================
// Sections
// =============================================================================

const SECTIONS: Section[] = [
  { id: 'briefing', label: 'Briefing', stories: BRIEFING_STORIES },
  { id: 'missions', label: 'Missions', stories: MISSION_STORIES },
  { id: 'drops', label: 'Drops', stories: DROP_STORIES },
  { id: 'watchlist', label: 'Watchlist', stories: WATCHLIST_STORIES },
  { id: 'ledger', label: 'Ledger', stories: LEDGER_STORIES },
];

// =============================================================================
// Issue
// =============================================================================

export const MOCK_ISSUE: Issue = {
  id: 'issue-2025-w04',
  title: 'Intelligence Briefing',
  timeWindow: 'Jan 19–Jan 25',
  status: 'OPERATIONAL',
  trustTier: 'SILVER',
  signalQuality: 0.82,
  sections: SECTIONS,
  activeMissions: 3,
};

// =============================================================================
// Timeline Events
// =============================================================================

export const MOCK_TIMELINE: TimelineEvent[] = [
  { id: 'tl-1', type: 'run', label: 'Fab gate passed', storyId: 'story-3', timestamp: Date.now() - 1000 * 60 * 30 },
  { id: 'tl-2', type: 'alert', label: 'Threshold warning', storyId: 'story-4', timestamp: Date.now() - 1000 * 60 * 60 },
  { id: 'tl-3', type: 'mission', label: 'Batch #47 verified', storyId: 'mission-1', timestamp: Date.now() - 1000 * 60 * 60 * 2 },
  { id: 'tl-4', type: 'drop', label: 'Library synced', storyId: 'drop-1', timestamp: Date.now() - 1000 * 60 * 60 * 4 },
  { id: 'tl-5', type: 'run', label: 'Pipeline complete', timestamp: Date.now() - 1000 * 60 * 60 * 6 },
  { id: 'tl-6', type: 'receipt', label: 'Proof recorded', receiptHash: 'ae7f3c', timestamp: Date.now() - 1000 * 60 * 60 * 8 },
  { id: 'tl-7', type: 'mission', label: 'Assets shipped', timestamp: Date.now() - 1000 * 60 * 60 * 10 },
  { id: 'tl-8', type: 'run', label: 'Gate validation', timestamp: Date.now() - 1000 * 60 * 60 * 12 },
];

// =============================================================================
// Margin Context (for selected stories)
// =============================================================================

export const MOCK_MARGINS: Record<string, MarginContext> = {
  'story-1': {
    storyId: 'story-1',
    significance: 'This spread represents a rare inefficiency in the settlement layer. Capturing it requires batch timing precision but offers near-guaranteed returns.',
    relatedDrops: [
      { id: 'drop-gate-config', title: 'Gate Config v2.1', type: 'config' },
    ],
    sources: [
      { cluster: 'Aegis', confidence: 0.87, timestamp: Date.now() - 1000 * 60 * 30 },
      { cluster: 'Alpha', confidence: 0.91, timestamp: Date.now() - 1000 * 60 * 45 },
    ],
    receipts: [
      { hash: 'ae7f3c2d', type: 'verification', timestamp: Date.now() - 1000 * 60 * 60 },
      { hash: 'b4e8a1f0', type: 'settlement', timestamp: Date.now() - 1000 * 60 * 90 },
    ],
  },
  'story-3': {
    storyId: 'story-3',
    significance: 'Speculative execution is proving its value. The 3.2x gain compounds when combined with smart routing.',
    relatedDrops: [
      { id: 'run-4521', title: 'Fab Run #4521', type: 'run' },
      { id: 'run-4518', title: 'Fab Run #4518', type: 'run' },
    ],
    sources: [
      { cluster: 'Opus', confidence: 0.78, timestamp: Date.now() - 1000 * 60 * 60 * 4 },
    ],
    receipts: [
      { hash: 'c7d2e9a3', type: 'run-proof', timestamp: Date.now() - 1000 * 60 * 60 * 4 },
    ],
  },
  'story-4': {
    storyId: 'story-4',
    significance: 'False positives waste compute. This needs immediate attention to maintain pipeline efficiency.',
    relatedDrops: [],
    sources: [
      { cluster: 'Aegis', confidence: 0.65, timestamp: Date.now() - 1000 * 60 * 60 * 6 },
    ],
    receipts: [],
  },
};
