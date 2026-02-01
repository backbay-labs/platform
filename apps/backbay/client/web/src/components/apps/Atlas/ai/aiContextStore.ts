import { create } from 'zustand';
import type { PanelConfig, KernelId } from '../types';

export interface AIMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  panelContext?: string;
}

interface AIContextState {
  // Current context for AI
  focusedPanel: PanelConfig | null;
  focusedSymbol: string | null;
  activeKernel: KernelId;
  researchTrail: string[];

  // Conversation state
  messages: AIMessage[];
  isStreaming: boolean;

  // Actions
  setFocusedPanel: (panel: PanelConfig | null) => void;
  setFocusedSymbol: (symbol: string | null) => void;
  setActiveKernel: (kernel: KernelId) => void;
  setResearchTrail: (trail: string[]) => void;
  addMessage: (message: Omit<AIMessage, 'id' | 'timestamp'>) => void;
  clearMessages: () => void;
  setStreaming: (streaming: boolean) => void;
}

export const useAIContextStore = create<AIContextState>((set, get) => ({
  focusedPanel: null,
  focusedSymbol: null,
  activeKernel: 'derivatives',
  researchTrail: [],
  messages: [],
  isStreaming: false,

  setFocusedPanel: (panel) => set({ focusedPanel: panel }),
  setFocusedSymbol: (symbol) => set({ focusedSymbol: symbol }),
  setActiveKernel: (kernel) => set({ activeKernel: kernel }),
  setResearchTrail: (trail) => set({ researchTrail: trail }),

  addMessage: (message) => {
    const newMessage: AIMessage = {
      ...message,
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      timestamp: Date.now(),
    };
    set({ messages: [...get().messages, newMessage] });
  },

  clearMessages: () => set({ messages: [] }),
  setStreaming: (streaming) => set({ isStreaming: streaming }),
}));

// Build context string for AI prompts
export function buildContextPrompt(state: AIContextState): string {
  const parts: string[] = [];

  if (state.focusedSymbol) {
    parts.push(`Currently viewing: ${state.focusedSymbol}`);
  }

  if (state.focusedPanel) {
    parts.push(`Active panel: ${state.focusedPanel.type}`);
    if (state.focusedPanel.props.symbol) {
      parts.push(`Panel symbol: ${state.focusedPanel.props.symbol}`);
    }
  }

  parts.push(`Kernel: ${state.activeKernel}`);

  if (state.researchTrail.length > 0) {
    parts.push(`Research path: ${state.researchTrail.join(' → ')}`);
  }

  return parts.join('\n');
}
