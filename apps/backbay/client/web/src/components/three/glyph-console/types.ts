import type { RefObject } from 'react';

export interface GlyphConsole3DProps {
  phase?: number;
  htmlPortal?: RefObject<HTMLDivElement | null>;

  todaySummary: {
    actIndex: number;
    actCount: number;
    nowLabel: string;
    nextLabel?: string;
    leakMinutesToday?: number;
    completedBlocks?: number;
    plannedBlocks?: number;
  };

  constellationNodes: Array<{
    id: string;
    label: string;
    kind: 'mission' | 'leak' | 'comms' | 'broadcast' | 'other';
    importance?: number;
    hasUnread?: boolean;
  }>;

  glyphState: 'idle' | 'listening' | 'thinking' | 'responding' | 'error';
  isTyping: boolean;

  recentExchanges: Array<{
    id: string;
    role: 'user' | 'glyph';
    text: string;
  }>;

  onPromptSubmit: (text: string) => void;
  onNodeClick?: (id: string) => void;
  onTodayClick?: () => void;
}
