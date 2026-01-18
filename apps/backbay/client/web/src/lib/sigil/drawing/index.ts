/**
 * Drawing Module Exports
 * User sketch input and analysis for Baia
 */

// Types
export type {
  StrokePoint,
  RawStroke,
  DrawingTool,
  DrawingState,
  DetectedShape,
  ShapeParams,
  LineParams,
  CircleParams,
  ArcParams,
  PolygonParams,
  SpiralParams,
  DetectedSymmetry,
  SymmetryAnalysis,
  IntentionSuggestion,
  UserSketchGeometry,
  SketchAnalysis,
  DrawingAction,
} from './types';

export { CANVAS_SIZE, GRID_SIZE, GRID_SNAP_THRESHOLD } from './types';

// Path simplification
export { simplifyPath, calculatePathLength, resamplePath } from './simplify';

// SVG path conversion
export {
  strokeToSmoothPath,
  strokeToLinePath,
  strokeToCirclePath,
  strokeToArcPath,
  strokeToSvgPath,
  strokesToSigilPaths,
  extractJunctionNodes,
} from './toSvgPath';

// Shape detection
export {
  detectShape,
  detectLine,
  detectCircle,
  detectArc,
  detectSpiral,
  detectPolygon,
  analyzeStrokes,
} from './shapeDetector';

// Symmetry detection
export {
  detectSymmetry,
  calculateCenterOfMass,
  analyzeAngularDistribution,
  symmetryScoreFromDistribution,
  detectConcentricPattern,
  detectRadialRays,
} from './symmetryDetector';

// Intention prediction
export {
  predictIntentions,
  suggestStyle,
} from './intentionPredictor';

// Analysis orchestration
export {
  analyzeSketch,
  strokesToUserSketchGeometry,
  normalizeStrokes,
  quickAnalyze,
} from './analyzer';

// Hybrid generation
export {
  generateHybridGeometry,
  type HybridMode,
} from './hybridGenerator';
