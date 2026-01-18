/**
 * Drawing Canvas Type Definitions
 * Types for freehand drawing and geometric tool input
 */

export interface StrokePoint {
  x: number;
  y: number;
  pressure?: number;
  timestamp: number;
}

export interface RawStroke {
  id: string;
  points: StrokePoint[];
  tool: DrawingTool;
  completed: boolean;
}

export type DrawingTool = 'brush' | 'line' | 'arc' | 'circle';

export interface DrawingState {
  strokes: RawStroke[];
  activeStroke: RawStroke | null;
  tool: DrawingTool;
  brushSize: number;
  showGrid: boolean;
  snapToGrid: boolean;
}

export interface DetectedShape {
  type: 'line' | 'circle' | 'arc' | 'polygon' | 'spiral' | 'unknown';
  confidence: number;
  params: ShapeParams;
}

export type ShapeParams =
  | LineParams
  | CircleParams
  | ArcParams
  | PolygonParams
  | SpiralParams;

export interface LineParams {
  type: 'line';
  start: { x: number; y: number };
  end: { x: number; y: number };
  length: number;
  angle: number;
}

export interface CircleParams {
  type: 'circle';
  center: { x: number; y: number };
  radius: number;
}

export interface ArcParams {
  type: 'arc';
  center: { x: number; y: number };
  radius: number;
  startAngle: number;
  endAngle: number;
}

export interface PolygonParams {
  type: 'polygon';
  vertices: { x: number; y: number }[];
  sides: number;
  center: { x: number; y: number };
}

export interface SpiralParams {
  type: 'spiral';
  center: { x: number; y: number };
  startRadius: number;
  endRadius: number;
  turns: number;
}

export type DetectedSymmetry =
  | 'none'
  | 'bilateral'
  | 'radial4'
  | 'radial6'
  | 'radial8';

export interface SymmetryAnalysis {
  type: DetectedSymmetry;
  confidence: number;
  center: { x: number; y: number };
  axis?: number; // Angle of axis for bilateral symmetry
}

export interface IntentionSuggestion {
  theme: string;
  confidence: number;
  source: 'shape' | 'symmetry' | 'complexity';
}

export interface UserSketchGeometry {
  basePaths: import('../types').SigilPath[];
  baseNodes: import('../types').SigilNode[];
  detectedSymmetry: SymmetryAnalysis;
  centerOfMass: { x: number; y: number };
  suggestedStyle: import('../types').SigilStyle;
  suggestedIntentions: IntentionSuggestion[];
  bounds: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    width: number;
    height: number;
  };
}

export interface SketchAnalysis {
  shapes: DetectedShape[];
  symmetry: SymmetryAnalysis;
  complexity: number;
  strokeCount: number;
  totalLength: number;
  centerOfMass: { x: number; y: number };
  intentions: IntentionSuggestion[];
}

// Drawing action types for hook
export type DrawingAction =
  | { type: 'START_STROKE'; point: StrokePoint }
  | { type: 'CONTINUE_STROKE'; point: StrokePoint }
  | { type: 'END_STROKE' }
  | { type: 'SET_TOOL'; tool: DrawingTool }
  | { type: 'SET_BRUSH_SIZE'; size: number }
  | { type: 'TOGGLE_GRID' }
  | { type: 'TOGGLE_SNAP' }
  | { type: 'UNDO' }
  | { type: 'CLEAR' };

// Canvas constants
export const CANVAS_SIZE = 200;
export const GRID_SIZE = 10; // 20x20 grid
export const GRID_SNAP_THRESHOLD = GRID_SIZE / 2;
