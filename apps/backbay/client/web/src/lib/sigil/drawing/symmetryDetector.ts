/**
 * Symmetry Detection
 * Analyzes stroke distribution to detect symmetry patterns
 */

import type { RawStroke, DetectedSymmetry, SymmetryAnalysis, StrokePoint } from './types';

const TAU = Math.PI * 2;

/**
 * Analyze strokes for symmetry patterns
 */
export function detectSymmetry(strokes: RawStroke[]): SymmetryAnalysis {
  if (strokes.length === 0) {
    return {
      type: 'none',
      confidence: 0,
      center: { x: 0, y: 0 },
    };
  }

  // Calculate center of mass
  const center = calculateCenterOfMass(strokes);

  // Test different symmetry types
  const bilateral = testBilateralSymmetry(strokes, center);
  const radial4 = testRadialSymmetry(strokes, center, 4);
  const radial6 = testRadialSymmetry(strokes, center, 6);
  const radial8 = testRadialSymmetry(strokes, center, 8);

  // Find best match
  const results = [
    { type: 'bilateral' as DetectedSymmetry, ...bilateral },
    { type: 'radial4' as DetectedSymmetry, ...radial4 },
    { type: 'radial6' as DetectedSymmetry, ...radial6 },
    { type: 'radial8' as DetectedSymmetry, ...radial8 },
  ];

  results.sort((a, b) => b.confidence - a.confidence);

  const best = results[0];

  // Return 'none' if confidence is too low
  if (best.confidence < 0.3) {
    return {
      type: 'none',
      confidence: 1 - best.confidence,
      center,
    };
  }

  return {
    type: best.type,
    confidence: best.confidence,
    center,
    axis: best.axis,
  };
}

/**
 * Calculate center of mass of all strokes
 */
export function calculateCenterOfMass(strokes: RawStroke[]): { x: number; y: number } {
  let totalX = 0;
  let totalY = 0;
  let totalPoints = 0;

  for (const stroke of strokes) {
    for (const point of stroke.points) {
      totalX += point.x;
      totalY += point.y;
      totalPoints++;
    }
  }

  if (totalPoints === 0) {
    return { x: 0, y: 0 };
  }

  return {
    x: totalX / totalPoints,
    y: totalY / totalPoints,
  };
}

/**
 * Test for bilateral (mirror) symmetry
 */
function testBilateralSymmetry(
  strokes: RawStroke[],
  center: { x: number; y: number }
): { confidence: number; axis?: number } {
  // Collect all points
  const points: StrokePoint[] = [];
  for (const stroke of strokes) {
    points.push(...stroke.points);
  }

  if (points.length < 4) {
    return { confidence: 0 };
  }

  // Test multiple axis angles
  const axes = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4];
  let bestConfidence = 0;
  let bestAxis = 0;

  for (const axis of axes) {
    const confidence = testMirrorSymmetry(points, center, axis);
    if (confidence > bestConfidence) {
      bestConfidence = confidence;
      bestAxis = axis;
    }
  }

  return { confidence: bestConfidence, axis: bestAxis };
}

/**
 * Test mirror symmetry around a specific axis
 */
function testMirrorSymmetry(
  points: StrokePoint[],
  center: { x: number; y: number },
  axis: number
): number {
  let matchCount = 0;
  let totalCount = 0;

  const tolerance = 15; // Distance tolerance for matching points

  for (const point of points) {
    // Translate point relative to center
    const dx = point.x - center.x;
    const dy = point.y - center.y;

    // Rotate to align axis with x-axis
    const cos = Math.cos(-axis);
    const sin = Math.sin(-axis);
    const rotX = dx * cos - dy * sin;
    const rotY = dx * sin + dy * cos;

    // Mirror point (flip y in rotated space)
    const mirrorRotY = -rotY;

    // Rotate back
    const mirrorDx = rotX * Math.cos(axis) - mirrorRotY * Math.sin(axis);
    const mirrorDy = rotX * Math.sin(axis) + mirrorRotY * Math.cos(axis);

    // Convert back to absolute coordinates
    const mirrorX = mirrorDx + center.x;
    const mirrorY = mirrorDy + center.y;

    // Check if mirrored point has a nearby match
    let hasMatch = false;
    for (const other of points) {
      const dist = Math.sqrt(
        Math.pow(other.x - mirrorX, 2) + Math.pow(other.y - mirrorY, 2)
      );
      if (dist < tolerance) {
        hasMatch = true;
        break;
      }
    }

    if (hasMatch) matchCount++;
    totalCount++;
  }

  return totalCount > 0 ? matchCount / totalCount : 0;
}

/**
 * Test for radial symmetry with n-fold rotation
 */
function testRadialSymmetry(
  strokes: RawStroke[],
  center: { x: number; y: number },
  folds: number
): { confidence: number } {
  // Collect all points
  const points: StrokePoint[] = [];
  for (const stroke of strokes) {
    points.push(...stroke.points);
  }

  if (points.length < folds * 2) {
    return { confidence: 0 };
  }

  const rotationAngle = TAU / folds;
  const tolerance = 15;

  let totalMatches = 0;
  let totalChecks = 0;

  for (const point of points) {
    // Translate relative to center
    const dx = point.x - center.x;
    const dy = point.y - center.y;

    // Check each rotation
    let rotationMatches = 0;
    for (let i = 1; i < folds; i++) {
      const angle = rotationAngle * i;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      // Rotate point
      const rotX = dx * cos - dy * sin;
      const rotY = dx * sin + dy * cos;

      // Convert back to absolute
      const targetX = rotX + center.x;
      const targetY = rotY + center.y;

      // Check for nearby match
      for (const other of points) {
        const dist = Math.sqrt(
          Math.pow(other.x - targetX, 2) + Math.pow(other.y - targetY, 2)
        );
        if (dist < tolerance) {
          rotationMatches++;
          break;
        }
      }
    }

    // Point is symmetric if it matches at all rotations
    if (rotationMatches === folds - 1) {
      totalMatches++;
    }
    totalChecks++;
  }

  return { confidence: totalChecks > 0 ? totalMatches / totalChecks : 0 };
}

/**
 * Analyze angular distribution of strokes relative to center
 */
export function analyzeAngularDistribution(
  strokes: RawStroke[],
  center: { x: number; y: number }
): number[] {
  const buckets = new Array(8).fill(0); // 8 angular sectors
  const sectorSize = TAU / 8;

  for (const stroke of strokes) {
    for (const point of stroke.points) {
      const dx = point.x - center.x;
      const dy = point.y - center.y;
      let angle = Math.atan2(dy, dx);
      if (angle < 0) angle += TAU;

      const bucket = Math.floor(angle / sectorSize);
      buckets[bucket]++;
    }
  }

  // Normalize
  const total = buckets.reduce((a, b) => a + b, 0);
  if (total > 0) {
    return buckets.map(b => b / total);
  }

  return buckets;
}

/**
 * Calculate symmetry score from angular distribution
 */
export function symmetryScoreFromDistribution(distribution: number[]): number {
  // Compare opposite sectors for bilateral
  let bilateralScore = 0;
  for (let i = 0; i < distribution.length / 2; i++) {
    const opposite = i + distribution.length / 2;
    const diff = Math.abs(distribution[i] - distribution[opposite]);
    bilateralScore += 1 - diff * 2;
  }
  bilateralScore /= distribution.length / 2;

  return Math.max(0, bilateralScore);
}

/**
 * Detect if strokes form concentric patterns
 */
export function detectConcentricPattern(
  strokes: RawStroke[],
  center: { x: number; y: number }
): { isConcentric: boolean; rings: number } {
  // Group strokes by average distance from center
  const strokeDistances: { stroke: RawStroke; avgDist: number }[] = [];

  for (const stroke of strokes) {
    let totalDist = 0;
    for (const point of stroke.points) {
      totalDist += Math.sqrt(
        Math.pow(point.x - center.x, 2) + Math.pow(point.y - center.y, 2)
      );
    }
    const avgDist = totalDist / stroke.points.length;
    strokeDistances.push({ stroke, avgDist });
  }

  // Sort by distance
  strokeDistances.sort((a, b) => a.avgDist - b.avgDist);

  // Count distinct rings (strokes with significantly different distances)
  let rings = 0;
  let lastDist = -Infinity;
  const ringThreshold = 15;

  for (const { avgDist } of strokeDistances) {
    if (avgDist - lastDist > ringThreshold) {
      rings++;
      lastDist = avgDist;
    }
  }

  return {
    isConcentric: rings >= 2 && strokeDistances.length >= 2,
    rings,
  };
}

/**
 * Detect radial ray patterns (lines emanating from center)
 */
export function detectRadialRays(
  strokes: RawStroke[],
  center: { x: number; y: number }
): { isRadial: boolean; rayCount: number } {
  let rayCount = 0;
  const rayThreshold = 0.7; // How close to pointing at center to count

  for (const stroke of strokes) {
    if (stroke.points.length < 3) continue;

    const start = stroke.points[0];
    const end = stroke.points[stroke.points.length - 1];

    // Calculate stroke direction
    const strokeAngle = Math.atan2(end.y - start.y, end.x - start.x);

    // Calculate angle from midpoint to center
    const midX = (start.x + end.x) / 2;
    const midY = (start.y + end.y) / 2;
    const toCenter = Math.atan2(center.y - midY, center.x - midX);

    // Check if stroke roughly points toward/away from center
    let angleDiff = Math.abs(strokeAngle - toCenter);
    if (angleDiff > Math.PI) angleDiff = TAU - angleDiff;

    // Ray points toward or away from center
    if (angleDiff < Math.PI / 6 || angleDiff > (5 * Math.PI) / 6) {
      rayCount++;
    }
  }

  return {
    isRadial: rayCount >= 3,
    rayCount,
  };
}
