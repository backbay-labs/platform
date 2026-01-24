'use client';

/**
 * Folio Context - State Machine
 *
 * Manages the folio system state:
 * - Which folios are open
 * - Current section/page
 * - Selected story (triggers margin)
 * - Arc dial position
 */

import React, { createContext, useContext, useReducer, useCallback, useMemo, useEffect } from 'react';
import type { Issue, SectionId, Story, FolioState, TimelineEvent, MarginContext } from './types';
import { SECTION_ORDER } from './types';
import { MOCK_ISSUE, MOCK_TIMELINE, MOCK_MARGINS } from './mockData';

// =============================================================================
// Actions
// =============================================================================

type FolioAction =
  | { type: 'OPEN_LEFT_FOLIO'; section?: SectionId }
  | { type: 'OPEN_RIGHT_FOLIO' }
  | { type: 'CLOSE_LEFT_FOLIO' }
  | { type: 'CLOSE_RIGHT_FOLIO' }
  | { type: 'CLOSE_ALL_FOLIOS' }
  | { type: 'SELECT_STORY'; storyId: string }
  | { type: 'DESELECT_STORY' }
  | { type: 'SET_SECTION'; section: SectionId }
  | { type: 'SET_PAGE'; page: number }
  | { type: 'SET_ARC_POSITION'; position: number }
  | { type: 'NEXT_SECTION' }
  | { type: 'PREV_SECTION' }
  | { type: 'SET_ISSUE'; issue: Issue }
  | { type: 'SET_LOADING'; loading: boolean };

// =============================================================================
// Initial State
// =============================================================================

const initialState: FolioState = {
  issue: null,
  activeSection: 'briefing',
  selectedStoryId: null,
  leftFolioOpen: false,
  rightFolioOpen: false,
  arcPosition: 0,
  currentPage: 0,
  loading: true,
};

// =============================================================================
// Reducer
// =============================================================================

function folioReducer(state: FolioState, action: FolioAction): FolioState {
  switch (action.type) {
    case 'OPEN_LEFT_FOLIO':
      return {
        ...state,
        leftFolioOpen: true,
        activeSection: action.section ?? state.activeSection,
        arcPosition: action.section
          ? SECTION_ORDER.indexOf(action.section) / (SECTION_ORDER.length - 1)
          : state.arcPosition,
      };

    case 'OPEN_RIGHT_FOLIO':
      return {
        ...state,
        rightFolioOpen: true,
      };

    case 'CLOSE_LEFT_FOLIO':
      return {
        ...state,
        leftFolioOpen: false,
        selectedStoryId: null, // Deselect when closing
      };

    case 'CLOSE_RIGHT_FOLIO':
      return {
        ...state,
        rightFolioOpen: false,
        selectedStoryId: null,
      };

    case 'CLOSE_ALL_FOLIOS':
      return {
        ...state,
        leftFolioOpen: false,
        rightFolioOpen: false,
        selectedStoryId: null,
      };

    case 'SELECT_STORY':
      return {
        ...state,
        selectedStoryId: action.storyId,
        rightFolioOpen: true, // Auto-open margin on story select
      };

    case 'DESELECT_STORY':
      return {
        ...state,
        selectedStoryId: null,
      };

    case 'SET_SECTION': {
      const sectionIndex = SECTION_ORDER.indexOf(action.section);
      return {
        ...state,
        activeSection: action.section,
        arcPosition: sectionIndex / (SECTION_ORDER.length - 1),
        currentPage: 0,
        selectedStoryId: null,
      };
    }

    case 'SET_PAGE':
      return {
        ...state,
        currentPage: action.page,
      };

    case 'SET_ARC_POSITION': {
      // Map arc position (0-1) to section
      const sectionIndex = Math.round(action.position * (SECTION_ORDER.length - 1));
      const clampedIndex = Math.max(0, Math.min(sectionIndex, SECTION_ORDER.length - 1));
      return {
        ...state,
        arcPosition: action.position,
        activeSection: SECTION_ORDER[clampedIndex],
        currentPage: 0,
      };
    }

    case 'NEXT_SECTION': {
      const currentIndex = SECTION_ORDER.indexOf(state.activeSection);
      const nextIndex = Math.min(currentIndex + 1, SECTION_ORDER.length - 1);
      return {
        ...state,
        activeSection: SECTION_ORDER[nextIndex],
        arcPosition: nextIndex / (SECTION_ORDER.length - 1),
        currentPage: 0,
        selectedStoryId: null,
      };
    }

    case 'PREV_SECTION': {
      const currentIndex = SECTION_ORDER.indexOf(state.activeSection);
      const prevIndex = Math.max(currentIndex - 1, 0);
      return {
        ...state,
        activeSection: SECTION_ORDER[prevIndex],
        arcPosition: prevIndex / (SECTION_ORDER.length - 1),
        currentPage: 0,
        selectedStoryId: null,
      };
    }

    case 'SET_ISSUE':
      return {
        ...state,
        issue: action.issue,
        loading: false,
      };

    case 'SET_LOADING':
      return {
        ...state,
        loading: action.loading,
      };

    default:
      return state;
  }
}

// =============================================================================
// Context Types
// =============================================================================

interface FolioContextValue extends FolioState {
  // Actions
  openLeftFolio: (section?: SectionId) => void;
  openRightFolio: () => void;
  closeLeftFolio: () => void;
  closeRightFolio: () => void;
  closeAllFolios: () => void;
  selectStory: (storyId: string) => void;
  deselectStory: () => void;
  setSection: (section: SectionId) => void;
  setPage: (page: number) => void;
  setArcPosition: (position: number) => void;
  nextSection: () => void;
  prevSection: () => void;

  // Derived data
  currentSection: import('./types').Section | null;
  selectedStory: Story | null;
  marginContext: MarginContext | null;
  timeline: TimelineEvent[];
}

const FolioContext = createContext<FolioContextValue | null>(null);

// =============================================================================
// Provider
// =============================================================================

interface FolioProviderProps {
  children: React.ReactNode;
}

export function FolioProvider({ children }: FolioProviderProps) {
  const [state, dispatch] = useReducer(folioReducer, initialState);

  // Load mock data on mount
  useEffect(() => {
    // Simulate loading
    const timer = setTimeout(() => {
      dispatch({ type: 'SET_ISSUE', issue: MOCK_ISSUE });
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  // Actions
  const openLeftFolio = useCallback((section?: SectionId) => {
    dispatch({ type: 'OPEN_LEFT_FOLIO', section });
  }, []);

  const openRightFolio = useCallback(() => {
    dispatch({ type: 'OPEN_RIGHT_FOLIO' });
  }, []);

  const closeLeftFolio = useCallback(() => {
    dispatch({ type: 'CLOSE_LEFT_FOLIO' });
  }, []);

  const closeRightFolio = useCallback(() => {
    dispatch({ type: 'CLOSE_RIGHT_FOLIO' });
  }, []);

  const closeAllFolios = useCallback(() => {
    dispatch({ type: 'CLOSE_ALL_FOLIOS' });
  }, []);

  const selectStory = useCallback((storyId: string) => {
    dispatch({ type: 'SELECT_STORY', storyId });
  }, []);

  const deselectStory = useCallback(() => {
    dispatch({ type: 'DESELECT_STORY' });
  }, []);

  const setSection = useCallback((section: SectionId) => {
    dispatch({ type: 'SET_SECTION', section });
  }, []);

  const setPage = useCallback((page: number) => {
    dispatch({ type: 'SET_PAGE', page });
  }, []);

  const setArcPosition = useCallback((position: number) => {
    dispatch({ type: 'SET_ARC_POSITION', position });
  }, []);

  const nextSection = useCallback(() => {
    dispatch({ type: 'NEXT_SECTION' });
  }, []);

  const prevSection = useCallback(() => {
    dispatch({ type: 'PREV_SECTION' });
  }, []);

  // Derived data
  const currentSection = useMemo(() => {
    if (!state.issue) return null;
    return state.issue.sections.find((s) => s.id === state.activeSection) ?? null;
  }, [state.issue, state.activeSection]);

  const selectedStory = useMemo(() => {
    if (!state.issue || !state.selectedStoryId) return null;
    for (const section of state.issue.sections) {
      const story = section.stories.find((s) => s.id === state.selectedStoryId);
      if (story) return story;
    }
    return null;
  }, [state.issue, state.selectedStoryId]);

  const marginContext = useMemo(() => {
    if (!state.selectedStoryId) return null;
    return MOCK_MARGINS[state.selectedStoryId] ?? null;
  }, [state.selectedStoryId]);

  const value: FolioContextValue = useMemo(
    () => ({
      ...state,
      openLeftFolio,
      openRightFolio,
      closeLeftFolio,
      closeRightFolio,
      closeAllFolios,
      selectStory,
      deselectStory,
      setSection,
      setPage,
      setArcPosition,
      nextSection,
      prevSection,
      currentSection,
      selectedStory,
      marginContext,
      timeline: MOCK_TIMELINE,
    }),
    [
      state,
      openLeftFolio,
      openRightFolio,
      closeLeftFolio,
      closeRightFolio,
      closeAllFolios,
      selectStory,
      deselectStory,
      setSection,
      setPage,
      setArcPosition,
      nextSection,
      prevSection,
      currentSection,
      selectedStory,
      marginContext,
    ]
  );

  return <FolioContext.Provider value={value}>{children}</FolioContext.Provider>;
}

// =============================================================================
// Hook
// =============================================================================

export function useFolio(): FolioContextValue {
  const context = useContext(FolioContext);
  if (!context) {
    throw new Error('useFolio must be used within a FolioProvider');
  }
  return context;
}
