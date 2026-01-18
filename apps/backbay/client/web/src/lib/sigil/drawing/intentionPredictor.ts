/**
 * Intention Predictor
 * Maps geometric analysis to suggested intentions/themes
 */

import type {
  DetectedShape,
  SymmetryAnalysis,
  IntentionSuggestion,
  RawStroke,
  DetectedSymmetry,
} from './types';
import { analyzeStrokes } from './shapeDetector';
import { detectSymmetry, detectConcentricPattern, detectRadialRays } from './symmetryDetector';

/**
 * Shape pattern to intention theme mappings
 */
const SHAPE_INTENTIONS: Record<string, string[]> = {
  // Concentric circles
  concentricCircles: ['protection', 'wholeness', 'cycles', 'centering', 'boundaries'],

  // Radial patterns
  radialLines: ['power', 'expansion', 'manifestation', 'energy', 'radiance'],

  // Spirals
  spiral: ['growth', 'transformation', 'journey', 'evolution', 'flow'],

  // Vertical lines
  vertical: ['stability', 'grounding', 'strength', 'connection', 'ascension'],

  // Horizontal lines
  horizontal: ['balance', 'connection', 'peace', 'horizon', 'calm'],

  // Triangles
  triangle: ['aspiration', 'focus', 'achievement', 'direction', 'trinity'],

  // Squares/grids
  square: ['structure', 'foundation', 'order', 'stability', 'material'],

  // Crossed lines
  cross: ['unity', 'intersection', 'decision', 'crossroads', 'balance'],

  // Circles
  circle: ['unity', 'eternity', 'wholeness', 'completion', 'infinity'],

  // Arcs
  arc: ['embrace', 'protection', 'shelter', 'transition', 'bridge'],
};

/**
 * Symmetry type to intention theme mappings
 */
const SYMMETRY_INTENTIONS: Record<DetectedSymmetry, string[]> = {
  none: ['creativity', 'uniqueness', 'freedom', 'spontaneity', 'individuality'],
  bilateral: ['balance', 'duality', 'harmony', 'reflection', 'partnership'],
  radial4: ['stability', 'earth', 'cardinal', 'seasons', 'foundation'],
  radial6: ['flow', 'water', 'organic', 'nature', 'hexagonal'],
  radial8: ['completion', 'cosmic', 'infinity', 'regeneration', 'abundance'],
};

/**
 * Complexity-based intention mappings
 */
const COMPLEXITY_INTENTIONS: Record<'simple' | 'moderate' | 'complex', string[]> = {
  simple: ['focus', 'clarity', 'simplicity', 'essence', 'purity'],
  moderate: ['balance', 'intention', 'purpose', 'direction', 'meaning'],
  complex: ['abundance', 'complexity', 'depth', 'richness', 'layers'],
};

interface AnalysisContext {
  shapes: DetectedShape[];
  symmetry: SymmetryAnalysis;
  strokeCount: number;
  hasConcentricPattern: boolean;
  hasRadialRays: boolean;
  totalLength: number;
  centerOfMass: { x: number; y: number };
}

/**
 * Predict intentions from stroke analysis
 */
export function predictIntentions(
  strokes: RawStroke[],
  centerOfMass: { x: number; y: number }
): IntentionSuggestion[] {
  if (strokes.length === 0) {
    return [];
  }

  // Analyze strokes
  const shapes = analyzeStrokes(strokes);
  const symmetry = detectSymmetry(strokes);
  const concentricAnalysis = detectConcentricPattern(strokes, centerOfMass);
  const radialAnalysis = detectRadialRays(strokes, centerOfMass);

  const context: AnalysisContext = {
    shapes,
    symmetry,
    strokeCount: strokes.length,
    hasConcentricPattern: concentricAnalysis.isConcentric,
    hasRadialRays: radialAnalysis.isRadial,
    totalLength: calculateTotalLength(strokes),
    centerOfMass,
  };

  const suggestions: IntentionSuggestion[] = [];

  // Add shape-based suggestions
  suggestions.push(...getShapeSuggestions(context));

  // Add symmetry-based suggestions
  suggestions.push(...getSymmetrySuggestions(context));

  // Add complexity-based suggestions
  suggestions.push(...getComplexitySuggestions(context));

  // Sort by confidence and deduplicate
  const uniqueSuggestions = deduplicateSuggestions(suggestions);
  uniqueSuggestions.sort((a, b) => b.confidence - a.confidence);

  // Return top 5
  return uniqueSuggestions.slice(0, 5);
}

/**
 * Get suggestions based on detected shapes
 */
function getShapeSuggestions(context: AnalysisContext): IntentionSuggestion[] {
  const suggestions: IntentionSuggestion[] = [];

  // Concentric patterns
  if (context.hasConcentricPattern) {
    const themes = SHAPE_INTENTIONS.concentricCircles;
    for (const theme of themes.slice(0, 2)) {
      suggestions.push({
        theme,
        confidence: 0.8,
        source: 'shape',
      });
    }
  }

  // Radial patterns
  if (context.hasRadialRays) {
    const themes = SHAPE_INTENTIONS.radialLines;
    for (const theme of themes.slice(0, 2)) {
      suggestions.push({
        theme,
        confidence: 0.75,
        source: 'shape',
      });
    }
  }

  // Individual shapes
  for (const shape of context.shapes) {
    if (shape.confidence < 0.5) continue;

    let themes: string[] = [];

    switch (shape.type) {
      case 'spiral':
        themes = SHAPE_INTENTIONS.spiral;
        break;
      case 'circle':
        themes = SHAPE_INTENTIONS.circle;
        break;
      case 'arc':
        themes = SHAPE_INTENTIONS.arc;
        break;
      case 'line':
        // Check if vertical or horizontal
        const params = shape.params as { angle?: number };
        if (params.angle !== undefined) {
          const absAngle = Math.abs(params.angle);
          if (absAngle < Math.PI / 6 || absAngle > (5 * Math.PI) / 6) {
            themes = SHAPE_INTENTIONS.horizontal;
          } else if (absAngle > Math.PI / 3 && absAngle < (2 * Math.PI) / 3) {
            themes = SHAPE_INTENTIONS.vertical;
          }
        }
        break;
      case 'polygon':
        const polygonParams = shape.params as { sides?: number };
        if (polygonParams.sides === 3) {
          themes = SHAPE_INTENTIONS.triangle;
        } else if (polygonParams.sides === 4) {
          themes = SHAPE_INTENTIONS.square;
        }
        break;
    }

    for (const theme of themes.slice(0, 2)) {
      suggestions.push({
        theme,
        confidence: shape.confidence * 0.7,
        source: 'shape',
      });
    }
  }

  // Cross pattern detection
  if (hasCrossPattern(context.shapes)) {
    for (const theme of SHAPE_INTENTIONS.cross.slice(0, 2)) {
      suggestions.push({
        theme,
        confidence: 0.7,
        source: 'shape',
      });
    }
  }

  return suggestions;
}

/**
 * Get suggestions based on symmetry
 */
function getSymmetrySuggestions(context: AnalysisContext): IntentionSuggestion[] {
  const suggestions: IntentionSuggestion[] = [];
  const themes = SYMMETRY_INTENTIONS[context.symmetry.type];

  for (const theme of themes.slice(0, 2)) {
    suggestions.push({
      theme,
      confidence: context.symmetry.confidence * 0.6,
      source: 'symmetry',
    });
  }

  return suggestions;
}

/**
 * Get suggestions based on complexity
 */
function getComplexitySuggestions(context: AnalysisContext): IntentionSuggestion[] {
  const suggestions: IntentionSuggestion[] = [];

  let complexity: 'simple' | 'moderate' | 'complex';
  if (context.strokeCount <= 3) {
    complexity = 'simple';
  } else if (context.strokeCount <= 7) {
    complexity = 'moderate';
  } else {
    complexity = 'complex';
  }

  const themes = COMPLEXITY_INTENTIONS[complexity];

  for (const theme of themes.slice(0, 2)) {
    suggestions.push({
      theme,
      confidence: 0.5,
      source: 'complexity',
    });
  }

  return suggestions;
}

/**
 * Check for crossed lines pattern
 */
function hasCrossPattern(shapes: DetectedShape[]): boolean {
  const lines = shapes.filter(s => s.type === 'line' && s.confidence > 0.5);

  if (lines.length < 2) return false;

  // Check if any two lines are roughly perpendicular
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const angle1 = (lines[i].params as { angle?: number }).angle ?? 0;
      const angle2 = (lines[j].params as { angle?: number }).angle ?? 0;

      let angleDiff = Math.abs(angle1 - angle2);
      if (angleDiff > Math.PI) angleDiff = Math.PI * 2 - angleDiff;

      // Check for perpendicular (90 degrees ± 20)
      if (Math.abs(angleDiff - Math.PI / 2) < Math.PI / 9) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Calculate total stroke length
 */
function calculateTotalLength(strokes: RawStroke[]): number {
  let total = 0;

  for (const stroke of strokes) {
    for (let i = 1; i < stroke.points.length; i++) {
      const dx = stroke.points[i].x - stroke.points[i - 1].x;
      const dy = stroke.points[i].y - stroke.points[i - 1].y;
      total += Math.sqrt(dx * dx + dy * dy);
    }
  }

  return total;
}

/**
 * Remove duplicate themes, keeping highest confidence
 */
function deduplicateSuggestions(suggestions: IntentionSuggestion[]): IntentionSuggestion[] {
  const themeMap = new Map<string, IntentionSuggestion>();

  for (const suggestion of suggestions) {
    const existing = themeMap.get(suggestion.theme);
    if (!existing || existing.confidence < suggestion.confidence) {
      themeMap.set(suggestion.theme, suggestion);
    }
  }

  return Array.from(themeMap.values());
}

/**
 * Suggest a sigil style based on drawing patterns
 */
export function suggestStyle(
  shapes: DetectedShape[],
  symmetry: SymmetryAnalysis,
  hasConcentricPattern: boolean,
  hasRadialRays: boolean
): import('../types').SigilStyle {
  // Gothic: concentric circles, radial patterns, arcs
  const gothicScore =
    (hasConcentricPattern ? 0.4 : 0) +
    (hasRadialRays ? 0.3 : 0) +
    shapes.filter(s => s.type === 'arc' || s.type === 'circle').length * 0.1;

  // Circuit: straight lines, grid patterns, right angles
  const circuitScore =
    shapes.filter(s => s.type === 'line').length * 0.15 +
    (symmetry.type === 'radial4' ? 0.3 : 0);

  // Runic: vertical/diagonal lines, minimal curves
  const lines = shapes.filter(s => s.type === 'line');
  const verticalLines = lines.filter(s => {
    const angle = Math.abs((s.params as { angle?: number }).angle ?? 0);
    return angle > Math.PI / 3 && angle < (2 * Math.PI) / 3;
  });
  const runicScore =
    verticalLines.length * 0.2 +
    (symmetry.type === 'bilateral' ? 0.2 : 0);

  // Organic: spirals, curves, flowing lines
  const organicScore =
    shapes.filter(s => s.type === 'spiral').length * 0.4 +
    shapes.filter(s => s.type === 'arc').length * 0.15 +
    (symmetry.type === 'radial6' || symmetry.type === 'radial8' ? 0.2 : 0);

  const scores = [
    { style: 'gothic' as const, score: gothicScore },
    { style: 'circuit' as const, score: circuitScore },
    { style: 'runic' as const, score: runicScore },
    { style: 'organic' as const, score: organicScore },
  ];

  scores.sort((a, b) => b.score - a.score);

  // Return highest scoring style, default to gothic if all low
  return scores[0].score > 0.2 ? scores[0].style : 'gothic';
}
