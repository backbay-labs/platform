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
  | 'docked'            // Orb is in taskbar or at rim
  | 'summoning'         // Ascending animation
  | 'open'              // Cardinal menu visible (legacy, kept for compatibility)
  | 'theater_expanding' // Orb expanding to fullscreen theater
  | 'theater'           // Immersive theater mode active
  | 'theater_collapsing'// Theater collapsing back to orb
  | 'dismissing'        // Descending animation
  | 'throwing'          // Being dragged/thrown
  | 'avatar';           // Avatar mode active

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
// Theater Types
// -----------------------------------------------------------------------------

export interface TheaterMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface ActionChip {
  id: string;
  label: string;
  icon?: string;
  action: () => void;
}

// Behavior system for complex orb animations
export type OrbBehavior =
  | 'idle'           // Floating in place with subtle motion
  | 'attentive'      // Focused on user, minimal drift
  | 'thinking'       // Processing, orbital motion
  | 'excited'        // Energetic, bouncy motion
  | 'curious'        // Tilting, exploring
  | 'speaking'       // Pulsing with speech
  | 'listening'      // Subtle expansion/contraction
  | 'wandering';     // Autonomous exploration

export interface OrbMotionTarget {
  x: number;
  y: number;
  duration?: number;  // ms, defaults to spring physics
  easing?: 'spring' | 'linear' | 'easeOut';
}

export interface OrbBehaviorState {
  current: OrbBehavior;
  intensity: number;      // 0-1, affects animation magnitude
  autoWander: boolean;    // Enable autonomous movement
  wanderBounds?: {        // Constrain wandering area
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  };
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

  // Behavior system for complex animations
  behavior: OrbBehaviorState;
  motionTarget: OrbMotionTarget | null;  // Current movement target

  // Theater state
  theaterScale: number;  // 0-1 for expansion animation
  theaterMessages: TheaterMessage[];
  pendingMessage: string | null;
  suggestedActions: ActionChip[];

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

  // Behavior actions
  setBehavior: (behavior: OrbBehavior, intensity?: number) => void;
  setAutoWander: (enabled: boolean, bounds?: OrbBehaviorState['wanderBounds']) => void;
  moveTo: (target: OrbMotionTarget) => void;
  clearMotionTarget: () => void;

  // Theater actions
  expandTheater: () => void;
  collapseTheater: () => void;
  setTheaterScale: (scale: number) => void;
  addTheaterMessage: (message: Omit<TheaterMessage, 'id' | 'timestamp'>) => void;
  clearTheaterMessages: () => void;
  setPendingMessage: (message: string | null) => void;
  setSuggestedActions: (actions: ActionChip[]) => void;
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

      // Behavior system
      behavior: {
        current: 'idle',
        intensity: 0.5,
        autoWander: false,
        wanderBounds: undefined,
      },
      motionTarget: null,

      // Theater state
      theaterScale: 0,
      theaterMessages: [],
      pendingMessage: null,
      suggestedActions: [],

      // Actions
      summon: () => {
        const state = get();
        if (state.phase !== 'docked') return;

        // Calculate center of screen
        const centerX = window.innerWidth / 2;
        const centerY = window.innerHeight / 2;

        // Go directly to theater mode
        set({
          phase: 'theater',
          theaterScale: 1,
          targetPosition: { x: centerX, y: centerY },
          orbPosition: { x: centerX, y: centerY },
        });
      },

      dismiss: () => {
        const state = get();
        // Allow dismiss from theater, open, or avatar phases
        const canDismiss = ['open', 'avatar', 'theater', 'theater_expanding'].includes(state.phase);
        if (!canDismiss) return;

        // For theater phases, trigger collapse animation first
        if (state.phase === 'theater' || state.phase === 'theater_expanding') {
          set({
            phase: 'theater_collapsing',
            expandedCardinal: null,
            expandedRadial: null,
          });
          return;
        }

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
        // Return to theater mode (the default experience)
        set({ phase: 'theater', theaterScale: 1 });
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

      // Behavior actions
      setBehavior: (current, intensity = 0.5) =>
        set((state) => ({
          behavior: { ...state.behavior, current, intensity },
        })),

      setAutoWander: (autoWander, wanderBounds) =>
        set((state) => ({
          behavior: { ...state.behavior, autoWander, wanderBounds },
        })),

      moveTo: (motionTarget) => set({ motionTarget }),

      clearMotionTarget: () => set({ motionTarget: null }),

      // Theater actions
      expandTheater: () => {
        const state = get();
        if (state.phase !== 'open' && state.phase !== 'summoning') return;

        set({
          phase: 'theater_expanding',
          theaterScale: 0,
        });
      },

      collapseTheater: () => {
        const state = get();
        // Allow collapsing from both theater and theater_expanding phases
        if (state.phase !== 'theater' && state.phase !== 'theater_expanding') return;

        set({
          phase: 'theater_collapsing',
          expandedCardinal: null,
          expandedRadial: null,
        });
      },

      setTheaterScale: (theaterScale) => set({ theaterScale }),

      addTheaterMessage: (message) => {
        const newMessage: TheaterMessage = {
          ...message,
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          timestamp: Date.now(),
        };
        set((state) => ({
          theaterMessages: [...state.theaterMessages, newMessage],
        }));
      },

      clearTheaterMessages: () => set({ theaterMessages: [] }),

      setPendingMessage: (pendingMessage) => set({ pendingMessage }),

      setSuggestedActions: (suggestedActions) => set({ suggestedActions }),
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
