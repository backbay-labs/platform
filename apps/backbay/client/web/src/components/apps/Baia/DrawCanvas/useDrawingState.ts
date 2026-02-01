'use client';

import { useReducer, useCallback, useRef } from 'react';
import type {
  DrawingState,
  RawStroke,
  StrokePoint,
  DrawingTool,
  DrawingAction,
} from '@/lib/sigil/drawing/types';
import { GRID_SIZE, GRID_SNAP_THRESHOLD } from '@/lib/sigil/drawing/types';

const initialState: DrawingState = {
  strokes: [],
  activeStroke: null,
  tool: 'brush',
  brushSize: 2,
  showGrid: false,
  snapToGrid: false,
};

function generateStrokeId(): string {
  return `stroke-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function snapToGridPoint(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.round(x / GRID_SIZE) * GRID_SIZE,
    y: Math.round(y / GRID_SIZE) * GRID_SIZE,
  };
}

function drawingReducer(state: DrawingState, action: DrawingAction): DrawingState {
  switch (action.type) {
    case 'START_STROKE': {
      let point = action.point;

      // Apply grid snap for geometric tools
      if (state.snapToGrid && state.tool !== 'brush') {
        const snapped = snapToGridPoint(point.x, point.y);
        point = { ...point, ...snapped };
      }

      const newStroke: RawStroke = {
        id: generateStrokeId(),
        points: [point],
        tool: state.tool,
        completed: false,
      };

      return {
        ...state,
        activeStroke: newStroke,
      };
    }

    case 'CONTINUE_STROKE': {
      if (!state.activeStroke) return state;

      let point = action.point;

      // For geometric tools, only track start and current point
      if (state.tool !== 'brush') {
        return {
          ...state,
          activeStroke: {
            ...state.activeStroke,
            points: [state.activeStroke.points[0], point],
          },
        };
      }

      // For brush, add point if moved enough
      const lastPoint = state.activeStroke.points[state.activeStroke.points.length - 1];
      const dx = point.x - lastPoint.x;
      const dy = point.y - lastPoint.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Minimum distance between points (adjust for smoother curves)
      if (dist < 2) return state;

      return {
        ...state,
        activeStroke: {
          ...state.activeStroke,
          points: [...state.activeStroke.points, point],
        },
      };
    }

    case 'END_STROKE': {
      if (!state.activeStroke) return state;

      // Apply final snap for geometric tools
      let finalStroke = state.activeStroke;

      if (state.snapToGrid && state.tool !== 'brush' && finalStroke.points.length >= 2) {
        const lastPoint = finalStroke.points[finalStroke.points.length - 1];
        const snapped = snapToGridPoint(lastPoint.x, lastPoint.y);
        finalStroke = {
          ...finalStroke,
          points: [
            finalStroke.points[0],
            { ...lastPoint, ...snapped },
          ],
        };
      }

      // Don't add empty or single-point strokes (except for click-based circles)
      if (finalStroke.points.length < 2 && state.tool === 'brush') {
        return {
          ...state,
          activeStroke: null,
        };
      }

      return {
        ...state,
        strokes: [...state.strokes, { ...finalStroke, completed: true }],
        activeStroke: null,
      };
    }

    case 'SET_TOOL':
      return {
        ...state,
        tool: action.tool,
      };

    case 'SET_BRUSH_SIZE':
      return {
        ...state,
        brushSize: action.size,
      };

    case 'TOGGLE_GRID':
      return {
        ...state,
        showGrid: !state.showGrid,
      };

    case 'TOGGLE_SNAP':
      return {
        ...state,
        snapToGrid: !state.snapToGrid,
      };

    case 'UNDO': {
      if (state.strokes.length === 0) return state;

      return {
        ...state,
        strokes: state.strokes.slice(0, -1),
      };
    }

    case 'CLEAR':
      return {
        ...state,
        strokes: [],
        activeStroke: null,
      };

    default:
      return state;
  }
}

export interface DrawingStateHook {
  state: DrawingState;
  startStroke: (point: StrokePoint) => void;
  continueStroke: (point: StrokePoint) => void;
  endStroke: () => void;
  setTool: (tool: DrawingTool) => void;
  setBrushSize: (size: number) => void;
  toggleGrid: () => void;
  toggleSnap: () => void;
  undo: () => void;
  clear: () => void;
  canUndo: boolean;
  strokeCount: number;
}

export function useDrawingState(): DrawingStateHook {
  const [state, dispatch] = useReducer(drawingReducer, initialState);

  const startStroke = useCallback((point: StrokePoint) => {
    dispatch({ type: 'START_STROKE', point });
  }, []);

  const continueStroke = useCallback((point: StrokePoint) => {
    dispatch({ type: 'CONTINUE_STROKE', point });
  }, []);

  const endStroke = useCallback(() => {
    dispatch({ type: 'END_STROKE' });
  }, []);

  const setTool = useCallback((tool: DrawingTool) => {
    dispatch({ type: 'SET_TOOL', tool });
  }, []);

  const setBrushSize = useCallback((size: number) => {
    dispatch({ type: 'SET_BRUSH_SIZE', size });
  }, []);

  const toggleGrid = useCallback(() => {
    dispatch({ type: 'TOGGLE_GRID' });
  }, []);

  const toggleSnap = useCallback(() => {
    dispatch({ type: 'TOGGLE_SNAP' });
  }, []);

  const undo = useCallback(() => {
    dispatch({ type: 'UNDO' });
  }, []);

  const clear = useCallback(() => {
    dispatch({ type: 'CLEAR' });
  }, []);

  return {
    state,
    startStroke,
    continueStroke,
    endStroke,
    setTool,
    setBrushSize,
    toggleGrid,
    toggleSnap,
    undo,
    clear,
    canUndo: state.strokes.length > 0,
    strokeCount: state.strokes.length,
  };
}
