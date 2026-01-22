/**
 * Sentinel State Store
 *
 * Manages the Sentinel orb summoning, dismissal, and docking state.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export type SentinelPhase =
  | 'docked'      // Orb is in taskbar or at rim
  | 'summoning'   // Ascending animation
  | 'open'        // Cardinal menu visible
  | 'dismissing'  // Descending animation
  | 'throwing'    // Being dragged/thrown
  | 'avatar';     // Avatar mode active

export type Edge = 'top' | 'left' | 'right';

export type DockedPosition =
  | 'taskbar'
  | { edge: Edge; percent: number };  // 0-1 along edge

export type Cardinal = 'N' | 'E' | 'S' | 'W';

export type ConversationState = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface DocketItem {
  id: string;
  position?: Cardinal;  // only for tier-1
  icon: string;
  label: string;
  action?: () => void;
  children?: DocketItem[];
}

export interface OrbPosition {
  x: number;
  y: number;
}

// -----------------------------------------------------------------------------
// Store Interface
// -----------------------------------------------------------------------------

interface SentinelState {
  // State
  phase: SentinelPhase;
  dockedPosition: DockedPosition;
  orbPosition: OrbPosition;
  targetPosition: OrbPosition;  // for animations
  expandedCardinal: Cardinal | null;
  expandedRadial: string | null;
  docket: DocketItem[];
  cameraPermission: 'prompt' | 'granted' | 'denied';

  // Computed - taskbar origin for tether
  taskbarOrigin: OrbPosition;

  // Cardinal configuration state
  visibleCardinals: string[];

  // Conversation state
  conversationState: ConversationState;
  isTextInputEnabled: boolean;
  isMuted: boolean;

  // Caption state
  currentCaption: string | null;

  // Actions
  summon: () => void;
  dismiss: () => void;
  setPhase: (phase: SentinelPhase) => void;
  setOrbPosition: (pos: OrbPosition) => void;
  setTargetPosition: (pos: OrbPosition) => void;
  throwTo: (velocity: { x: number; y: number }) => void;
  dockAt: (position: DockedPosition) => void;
  expandCardinal: (direction: Cardinal | null) => void;
  expandRadial: (itemId: string | null) => void;
  setDocket: (items: DocketItem[]) => void;
  enterAvatarMode: () => void;
  exitAvatarMode: () => void;
  setCameraPermission: (status: 'prompt' | 'granted' | 'denied') => void;
  setTaskbarOrigin: (pos: OrbPosition) => void;

  // Cardinal configuration actions
  setVisibleCardinals: (cardinals: string[]) => void;

  // Conversation actions
  setConversationState: (state: ConversationState) => void;
  toggleTextInput: () => void;
  toggleMute: () => void;

  // Caption actions
  setCurrentCaption: (text: string | null) => void;
}

// -----------------------------------------------------------------------------
// Default Docket
// -----------------------------------------------------------------------------

const defaultDocket: DocketItem[] = [
  { id: 'console', position: 'N', icon: 'terminal', label: 'Console' },
  { id: 'lens', position: 'E', icon: 'eye', label: 'Lens' },
  { id: 'avatar', position: 'S', icon: 'user', label: 'Avatar' },
  { id: 'vault', position: 'W', icon: 'vault', label: 'Vault' },
];

const defaultVisibleCardinals: string[] = ['console', 'lens', 'vault', 'avatar'];

// -----------------------------------------------------------------------------
// Store Implementation
// -----------------------------------------------------------------------------

export const useSentinelStore = create<SentinelState>()(
  persist(
    (set, get) => ({
      // Initial state
      phase: 'docked',
      dockedPosition: 'taskbar',
      orbPosition: { x: 0, y: 0 },
      targetPosition: { x: 0, y: 0 },
      expandedCardinal: null,
      expandedRadial: null,
      docket: defaultDocket,
      cameraPermission: 'prompt',
      taskbarOrigin: { x: 0, y: 0 },

      // Cardinal configuration state
      visibleCardinals: defaultVisibleCardinals,

      // Conversation state
      conversationState: 'idle',
      isTextInputEnabled: false,
      isMuted: false,

      // Caption state
      currentCaption: null,

      // Actions
      summon: () => {
        const state = get();
        if (state.phase !== 'docked') return;

        // Calculate center of screen
        const centerX = window.innerWidth / 2;
        const centerY = window.innerHeight / 2;

        set({
          phase: 'summoning',
          targetPosition: { x: centerX, y: centerY },
        });
      },

      dismiss: () => {
        const state = get();
        if (state.phase !== 'open' && state.phase !== 'avatar') return;

        set({
          phase: 'dismissing',
          targetPosition: state.taskbarOrigin,
          expandedCardinal: null,
          expandedRadial: null,
        });
      },

      setPhase: (phase) => set({ phase }),

      setOrbPosition: (orbPosition) => set({ orbPosition }),

      setTargetPosition: (targetPosition) => set({ targetPosition }),

      throwTo: (velocity) => {
        set({ phase: 'throwing' });
        // Physics handled by useThrowPhysics hook
      },

      dockAt: (dockedPosition) => {
        set({
          phase: 'docked',
          dockedPosition,
          expandedCardinal: null,
          expandedRadial: null,
        });
      },

      expandCardinal: (direction) => {
        set({
          expandedCardinal: direction,
          expandedRadial: null,  // collapse radial when changing cardinal
        });
      },

      expandRadial: (itemId) => {
        set({ expandedRadial: itemId });
      },

      setDocket: (docket) => set({ docket }),

      enterAvatarMode: () => {
        set({
          phase: 'avatar',
          expandedCardinal: null,
          expandedRadial: null,
        });
      },

      exitAvatarMode: () => {
        set({ phase: 'open' });
      },

      setCameraPermission: (cameraPermission) => set({ cameraPermission }),

      setTaskbarOrigin: (taskbarOrigin) => set({ taskbarOrigin }),

      // Cardinal configuration actions
      setVisibleCardinals: (visibleCardinals) => set({ visibleCardinals }),

      // Conversation actions
      setConversationState: (conversationState) => set({ conversationState }),

      toggleTextInput: () => set((state) => ({ isTextInputEnabled: !state.isTextInputEnabled })),

      toggleMute: () => set((state) => ({ isMuted: !state.isMuted })),

      // Caption actions
      setCurrentCaption: (currentCaption) => set({ currentCaption }),
    }),
    {
      name: 'sentinel-storage',
      partialize: (state) => ({
        dockedPosition: state.dockedPosition,
        cameraPermission: state.cameraPermission,
        visibleCardinals: state.visibleCardinals,
      }),
    }
  )
);
