/**
 * Folio Intelligence Periodical - Type Definitions
 *
 * The briefing is a newspaper you turn.
 * Issue → Section → Story
 */

// =============================================================================
// Core Types
// =============================================================================

export type StoryType = 'insight' | 'signal' | 'opportunity' | 'risk' | 'drop';

export type SectionId = 'briefing' | 'missions' | 'drops' | 'watchlist' | 'ledger';

export type TrustTier = 'BRONZE' | 'SILVER' | 'GOLD';

export type SystemStatus = 'OPERATIONAL' | 'DEGRADED' | 'WATCHLIST';

export type StoryAction = 'SIMULATE' | 'DEPLOY' | 'OPEN' | 'ARCHIVE';

// =============================================================================
// Story - Individual content item
// =============================================================================

export interface Story {
  id: string;
  type: StoryType;
  title: string;
  /** One-line gist shown always */
  dek: string;
  /** Expanded content shown on click */
  body?: string;
  /** Source cluster (Aegis/Alpha/Opus/Alexandria/Baia) */
  byline: string;
  timestamp: number;
  /** Confidence level 0-1 */
  confidence: number;
  /** Available actions for this story */
  actions: StoryAction[];
  /** Related artifact/run/receipt IDs */
  related?: string[];
  /** Ledger receipt pointer for provenance */
  provenance?: string;
  /** New since last view */
  isNew?: boolean;
  /** Requires attention */
  isUrgent?: boolean;
}

// =============================================================================
// Section - Group of stories
// =============================================================================

export interface Section {
  id: SectionId;
  label: string;
  stories: Story[];
}

// =============================================================================
// Issue - Complete briefing for a time period
// =============================================================================

export interface Issue {
  id: string;
  title: string;
  /** Display string like "Jan 18–Jan 24" */
  timeWindow: string;
  status: SystemStatus;
  trustTier: TrustTier;
  /** Signal quality 0-1 */
  signalQuality: number;
  sections: Section[];
  activeMissions: number;
}

// =============================================================================
// Timeline Events (for Margin rail)
// =============================================================================

export type TimelineEventType = 'run' | 'mission' | 'drop' | 'alert' | 'receipt';

export interface TimelineEvent {
  id: string;
  type: TimelineEventType;
  label: string;
  /** Links to a story */
  storyId?: string;
  timestamp: number;
  /** Optional ledger receipt hash */
  receiptHash?: string;
}

// =============================================================================
// Margin Context (The Margin folio content)
// =============================================================================

export interface MarginContext {
  /** The story this margin is for */
  storyId: string;
  /** "Why it matters" explanation */
  significance?: string;
  /** Related artifacts/drops */
  relatedDrops: Array<{
    id: string;
    title: string;
    type: string;
  }>;
  /** Source/confidence details */
  sources: Array<{
    cluster: string;
    confidence: number;
    timestamp: number;
  }>;
  /** Provenance receipts */
  receipts: Array<{
    hash: string;
    type: string;
    timestamp: number;
  }>;
}

// =============================================================================
// Folio State
// =============================================================================

export type FolioSide = 'left' | 'right';

export interface FolioState {
  /** Current issue data */
  issue: Issue | null;
  /** Currently active section */
  activeSection: SectionId;
  /** Currently selected story (triggers margin) */
  selectedStoryId: string | null;
  /** Left folio open state */
  leftFolioOpen: boolean;
  /** Right folio open state */
  rightFolioOpen: boolean;
  /** Arc dial angular position (0-1 maps to sections) */
  arcPosition: number;
  /** Page within current section */
  currentPage: number;
  /** Loading state */
  loading: boolean;
}

// =============================================================================
// Arc Dial
// =============================================================================

export interface ArcDialTick {
  section: SectionId;
  label: string;
  angle: number; // degrees from start
}

export const SECTION_ORDER: SectionId[] = [
  'briefing',
  'missions',
  'drops',
  'watchlist',
  'ledger',
];

export const SECTION_LABELS: Record<SectionId, string> = {
  briefing: 'Briefing',
  missions: 'Missions',
  drops: 'Drops',
  watchlist: 'Watchlist',
  ledger: 'Ledger',
};

// =============================================================================
// Hit Zones
// =============================================================================

export interface HitZone {
  id: string;
  /** Normalized coordinates 0-1 */
  bounds: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  };
  /** What happens on click */
  action: 'open-left' | 'open-right' | 'open-arc' | 'peek-headlines';
  /** Optional: default section to open */
  defaultSection?: SectionId;
}

// Default hit zones (simple left/right split)
export const DEFAULT_HIT_ZONES: HitZone[] = [
  {
    id: 'left-half',
    bounds: { x1: 0, y1: 0.1, x2: 0.5, y2: 0.85 },
    action: 'open-left',
    defaultSection: 'briefing',
  },
  {
    id: 'right-half',
    bounds: { x1: 0.5, y1: 0.1, x2: 1, y2: 0.85 },
    action: 'open-right',
  },
  {
    id: 'top-band',
    bounds: { x1: 0, y1: 0, x2: 1, y2: 0.1 },
    action: 'peek-headlines',
  },
  {
    id: 'bottom-band',
    bounds: { x1: 0.3, y1: 0.85, x2: 0.7, y2: 1 },
    action: 'open-arc',
  },
];
