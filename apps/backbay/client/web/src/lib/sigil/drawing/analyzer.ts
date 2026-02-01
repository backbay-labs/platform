/**
 * Sketch Analyzer
 * Orchestrates the analysis pipeline from raw strokes to UserSketchGeometry
 */

import type {
  RawStroke,
  UserSketchGeometry,
  SketchAnalysis,
  DetectedShape,
} from './types';
import type { SigilPath, SigilNode, SigilStyle } from '../types';
import { analyzeStrokes } from './shapeDetector';
import {
  detectSymmetry,
  calculateCenterOfMass,
  detectConcentricPattern,
  detectRadialRays,
} from './symmetryDetector';
import { predictIntentions, suggestStyle } from './intentionPredictor';
import { strokesToSigilPaths, extractJunctionNodes } from './toSvgPath';
import { calculatePathLength } from './simplify';

/**
 * Main analysis function - converts raw strokes to full sketch analysis
 */
export function analyzeSketch(strokes: RawStroke[]): SketchAnalysis {
  if (strokes.length === 0) {
    return {
      shapes: [],
      symmetry: { type: 'none', confidence: 0, center: { x: 0, y: 0 } },
      complexity: 0,
      strokeCount: 0,
      totalLength: 0,
      centerOfMass: { x: 0, y: 0 },
      intentions: [],
    };
  }

  // Calculate center of mass
  const centerOfMass = calculateCenterOfMass(strokes);

  // Detect shapes from each stroke
  const shapes = analyzeStrokes(strokes);

  // Detect symmetry patterns
  const symmetry = detectSymmetry(strokes);

  // Calculate complexity metrics
  const totalLength = strokes.reduce((sum, stroke) => {
    return sum + calculatePathLength(stroke.points);
  }, 0);

  const complexity = calculateComplexity(strokes, shapes);

  // Predict intentions based on analysis
  const intentions = predictIntentions(strokes, centerOfMass);

  return {
    shapes,
    symmetry,
    complexity,
    strokeCount: strokes.length,
    totalLength,
    centerOfMass,
    intentions,
  };
}

/**
 * Convert raw strokes to UserSketchGeometry for hybrid generation
 */
export function strokesToUserSketchGeometry(strokes: RawStroke[]): UserSketchGeometry {
  if (strokes.length === 0) {
    return {
      basePaths: [],
      baseNodes: [],
      detectedSymmetry: { type: 'none', confidence: 0, center: { x: 0, y: 0 } },
      centerOfMass: { x: 0, y: 0 },
      suggestedStyle: 'gothic',
      suggestedIntentions: [],
      bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0, width: 0, height: 0 },
    };
  }

  // Convert strokes to sigil paths and nodes
  const basePaths = strokesToSigilPaths(strokes);
  const baseNodes = extractJunctionNodes(strokes);

  // Run analysis
  const analysis = analyzeSketch(strokes);

  // Calculate bounds
  const bounds = calculateBounds(strokes);

  // Suggest style based on patterns
  const concentricAnalysis = detectConcentricPattern(strokes, analysis.centerOfMass);
  const radialAnalysis = detectRadialRays(strokes, analysis.centerOfMass);

  const suggestedStyle = suggestStyle(
    analysis.shapes,
    analysis.symmetry,
    concentricAnalysis.isConcentric,
    radialAnalysis.isRadial
  );

  return {
    basePaths,
    baseNodes,
    detectedSymmetry: analysis.symmetry,
    centerOfMass: analysis.centerOfMass,
    suggestedStyle,
    suggestedIntentions: analysis.intentions,
    bounds,
  };
}

/**
 * Calculate complexity score (0-10) from strokes
 */
function calculateComplexity(
  strokes: RawStroke[],
  shapes: DetectedShape[]
): number {
  // Base complexity from stroke count
  let complexity = Math.min(5, strokes.length * 0.5);

  // Add for unique shape types
  const shapeTypes = new Set(shapes.map(s => s.type));
  complexity += shapeTypes.size * 0.5;

  // Add for total point count (detail level)
  const totalPoints = strokes.reduce((sum, s) => sum + s.points.length, 0);
  complexity += Math.min(2, totalPoints / 100);

  // Add for shape confidence (intentionality)
  const avgConfidence = shapes.reduce((sum, s) => sum + s.confidence, 0) / shapes.length;
  complexity += avgConfidence;

  return Math.min(10, Math.max(1, Math.round(complexity)));
}

/**
 * Calculate bounding box of all strokes
 */
function calculateBounds(strokes: RawStroke[]): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const stroke of strokes) {
    for (const point of stroke.points) {
      minX = Math.min(minX, point.x);
      maxX = Math.max(maxX, point.x);
      minY = Math.min(minY, point.y);
      maxY = Math.max(maxY, point.y);
    }
  }

  // Handle empty case
  if (!isFinite(minX)) {
    return { minX: 0, maxX: 0, minY: 0, maxY: 0, width: 0, height: 0 };
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

/**
 * Normalize strokes to fit within canvas bounds
 * Centers the drawing and scales to fit the standard canvas size
 */
export function normalizeStrokes(
  strokes: RawStroke[],
  targetSize: number = 200,
  padding: number = 20
): RawStroke[] {
  if (strokes.length === 0) return strokes;

  const bounds = calculateBounds(strokes);

  if (bounds.width === 0 && bounds.height === 0) return strokes;

  // Calculate scale to fit
  const maxDimension = Math.max(bounds.width, bounds.height);
  const scale = (targetSize - padding * 2) / maxDimension;

  // Calculate center offset
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;

  // Transform strokes
  return strokes.map(stroke => ({
    ...stroke,
    points: stroke.points.map(point => ({
      ...point,
      x: (point.x - centerX) * scale,
      y: (point.y - centerY) * scale,
    })),
  }));
}

/**
 * Quick analysis for real-time feedback (lighter weight)
 */
export function quickAnalyze(strokes: RawStroke[]): {
  strokeCount: number;
  approximateComplexity: number;
  centerOfMass: { x: number; y: number };
} {
  if (strokes.length === 0) {
    return {
      strokeCount: 0,
      approximateComplexity: 1,
      centerOfMass: { x: 0, y: 0 },
    };
  }

  const centerOfMass = calculateCenterOfMass(strokes);
  const approximateComplexity = Math.min(10, Math.max(1, strokes.length));

  return {
    strokeCount: strokes.length,
    approximateComplexity,
    centerOfMass,
  };
}
