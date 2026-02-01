/**
 * Shape Detection from Raw Strokes
 * Detects geometric primitives from freehand input
 */

import type { StrokePoint, RawStroke, DetectedShape, LineParams, CircleParams, ArcParams, PolygonParams, SpiralParams } from './types';
import { calculatePathLength } from './simplify';

const TAU = Math.PI * 2;

/**
 * Detect shape type from a single stroke
 */
export function detectShape(stroke: RawStroke): DetectedShape {
  const { points, tool } = stroke;

  // For geometric tools, trust the tool type
  if (tool !== 'brush') {
    switch (tool) {
      case 'line':
        return detectLine(points);
      case 'circle':
        return detectCircle(points);
      case 'arc':
        return detectArc(points);
    }
  }

  // For brush strokes, analyze the geometry
  const lineResult = detectLine(points);
  const circleResult = detectCircle(points);
  const arcResult = detectArc(points);
  const spiralResult = detectSpiral(points);

  // Return highest confidence detection
  const results = [lineResult, circleResult, arcResult, spiralResult];
  results.sort((a, b) => b.confidence - a.confidence);

  // If best confidence is too low, return unknown
  if (results[0].confidence < 0.4) {
    return {
      type: 'unknown',
      confidence: 0,
      params: results[0].params,
    };
  }

  return results[0];
}

/**
 * Detect if stroke is approximately a straight line
 */
export function detectLine(points: StrokePoint[]): DetectedShape {
  if (points.length < 2) {
    return { type: 'unknown', confidence: 0, params: { type: 'line', start: { x: 0, y: 0 }, end: { x: 0, y: 0 }, length: 0, angle: 0 } };
  }

  const start = points[0];
  const end = points[points.length - 1];

  // Calculate direct distance and path length
  const directDist = Math.sqrt(
    Math.pow(end.x - start.x, 2) + Math.pow(end.y - start.y, 2)
  );
  const pathLength = calculatePathLength(points);

  // A line has path length close to direct distance
  const linearity = pathLength > 0 ? directDist / pathLength : 0;

  // Calculate average perpendicular deviation
  const avgDeviation = calculateAverageDeviation(points, start, end);
  const maxDimension = Math.max(
    Math.abs(end.x - start.x),
    Math.abs(end.y - start.y),
    1
  );
  const normalizedDeviation = avgDeviation / maxDimension;

  // Combine metrics for confidence
  const confidence = Math.min(1, linearity * (1 - normalizedDeviation * 2));

  const angle = Math.atan2(end.y - start.y, end.x - start.x);

  const params: LineParams = {
    type: 'line',
    start: { x: start.x, y: start.y },
    end: { x: end.x, y: end.y },
    length: directDist,
    angle,
  };

  return { type: 'line', confidence: Math.max(0, confidence), params };
}

/**
 * Detect if stroke is approximately a circle
 */
export function detectCircle(points: StrokePoint[]): DetectedShape {
  if (points.length < 8) {
    return { type: 'unknown', confidence: 0, params: { type: 'circle', center: { x: 0, y: 0 }, radius: 0 } };
  }

  // Fit circle using least squares
  const circle = fitCircle(points);

  if (!circle || circle.radius < 5) {
    return { type: 'circle', confidence: 0, params: { type: 'circle', center: { x: 0, y: 0 }, radius: 0 } };
  }

  // Calculate how well points fit the circle
  let totalError = 0;
  for (const point of points) {
    const dist = Math.sqrt(
      Math.pow(point.x - circle.cx, 2) + Math.pow(point.y - circle.cy, 2)
    );
    totalError += Math.abs(dist - circle.radius);
  }
  const avgError = totalError / points.length;

  // Check if stroke is closed (endpoint near start)
  const closeness = Math.sqrt(
    Math.pow(points[points.length - 1].x - points[0].x, 2) +
    Math.pow(points[points.length - 1].y - points[0].y, 2)
  );
  const closedBonus = closeness < circle.radius * 0.3 ? 0.2 : 0;

  // Calculate confidence based on fitting error
  const normalizedError = avgError / circle.radius;
  const confidence = Math.max(0, Math.min(1, (1 - normalizedError * 2) + closedBonus));

  const params: CircleParams = {
    type: 'circle',
    center: { x: circle.cx, y: circle.cy },
    radius: circle.radius,
  };

  return { type: 'circle', confidence, params };
}

/**
 * Detect if stroke is approximately an arc
 */
export function detectArc(points: StrokePoint[]): DetectedShape {
  if (points.length < 5) {
    return { type: 'unknown', confidence: 0, params: { type: 'arc', center: { x: 0, y: 0 }, radius: 0, startAngle: 0, endAngle: 0 } };
  }

  // Fit circle to the arc
  const circle = fitCircle(points);

  if (!circle || circle.radius < 5) {
    return { type: 'arc', confidence: 0, params: { type: 'arc', center: { x: 0, y: 0 }, radius: 0, startAngle: 0, endAngle: 0 } };
  }

  // Calculate how well points fit the circle
  let totalError = 0;
  for (const point of points) {
    const dist = Math.sqrt(
      Math.pow(point.x - circle.cx, 2) + Math.pow(point.y - circle.cy, 2)
    );
    totalError += Math.abs(dist - circle.radius);
  }
  const avgError = totalError / points.length;

  // Calculate start and end angles
  const startAngle = Math.atan2(
    points[0].y - circle.cy,
    points[0].x - circle.cx
  );
  const endAngle = Math.atan2(
    points[points.length - 1].y - circle.cy,
    points[points.length - 1].x - circle.cx
  );

  // Arc should NOT be closed (unlike circle)
  const closeness = Math.sqrt(
    Math.pow(points[points.length - 1].x - points[0].x, 2) +
    Math.pow(points[points.length - 1].y - points[0].y, 2)
  );
  const openBonus = closeness > circle.radius * 0.3 ? 0.15 : 0;

  // Calculate confidence
  const normalizedError = avgError / circle.radius;
  const confidence = Math.max(0, Math.min(1, (1 - normalizedError * 2) + openBonus));

  const params: ArcParams = {
    type: 'arc',
    center: { x: circle.cx, y: circle.cy },
    radius: circle.radius,
    startAngle,
    endAngle,
  };

  return { type: 'arc', confidence, params };
}

/**
 * Detect if stroke is a spiral
 */
export function detectSpiral(points: StrokePoint[]): DetectedShape {
  if (points.length < 20) {
    return { type: 'spiral', confidence: 0, params: { type: 'spiral', center: { x: 0, y: 0 }, startRadius: 0, endRadius: 0, turns: 0 } };
  }

  // Calculate center of mass
  let cx = 0, cy = 0;
  for (const p of points) {
    cx += p.x;
    cy += p.y;
  }
  cx /= points.length;
  cy /= points.length;

  // Calculate distances from center
  const distances = points.map(p =>
    Math.sqrt(Math.pow(p.x - cx, 2) + Math.pow(p.y - cy, 2))
  );

  // Calculate angles
  const angles = points.map(p =>
    Math.atan2(p.y - cy, p.x - cx)
  );

  // Unwrap angles to detect multiple rotations
  const unwrappedAngles: number[] = [angles[0]];
  for (let i = 1; i < angles.length; i++) {
    let diff = angles[i] - angles[i - 1];
    if (diff > Math.PI) diff -= TAU;
    if (diff < -Math.PI) diff += TAU;
    unwrappedAngles.push(unwrappedAngles[i - 1] + diff);
  }

  // Calculate total angular displacement
  const totalRotation = Math.abs(unwrappedAngles[unwrappedAngles.length - 1] - unwrappedAngles[0]);
  const turns = totalRotation / TAU;

  // Check if radius is monotonically increasing/decreasing
  let increasing = 0, decreasing = 0;
  for (let i = 1; i < distances.length; i++) {
    if (distances[i] > distances[i - 1]) increasing++;
    else if (distances[i] < distances[i - 1]) decreasing++;
  }

  const monotonicRatio = Math.max(increasing, decreasing) / (distances.length - 1);

  // Spiral needs at least 1 turn and monotonic radius change
  const confidence = turns > 0.8
    ? Math.min(1, monotonicRatio * Math.min(1, turns / 2))
    : 0;

  const params: SpiralParams = {
    type: 'spiral',
    center: { x: cx, y: cy },
    startRadius: distances[0],
    endRadius: distances[distances.length - 1],
    turns,
  };

  return { type: 'spiral', confidence, params };
}

/**
 * Detect polygon from stroke (for closed freehand shapes)
 */
export function detectPolygon(stroke: RawStroke): DetectedShape {
  const { points } = stroke;

  if (points.length < 10) {
    return { type: 'unknown', confidence: 0, params: { type: 'polygon', vertices: [], sides: 0, center: { x: 0, y: 0 } } };
  }

  // Check if closed
  const closeDist = Math.sqrt(
    Math.pow(points[points.length - 1].x - points[0].x, 2) +
    Math.pow(points[points.length - 1].y - points[0].y, 2)
  );

  if (closeDist > 30) {
    return { type: 'polygon', confidence: 0, params: { type: 'polygon', vertices: [], sides: 0, center: { x: 0, y: 0 } } };
  }

  // Find corners using angle-based detection
  const corners = findCorners(points);

  if (corners.length < 3 || corners.length > 8) {
    return { type: 'polygon', confidence: 0, params: { type: 'polygon', vertices: [], sides: 0, center: { x: 0, y: 0 } } };
  }

  // Calculate center
  let cx = 0, cy = 0;
  for (const corner of corners) {
    cx += corner.x;
    cy += corner.y;
  }
  cx /= corners.length;
  cy /= corners.length;

  const params: PolygonParams = {
    type: 'polygon',
    vertices: corners.map(c => ({ x: c.x, y: c.y })),
    sides: corners.length,
    center: { x: cx, y: cy },
  };

  // Confidence based on regularity
  const confidence = 0.6; // Base confidence for detected polygon

  return { type: 'polygon', confidence, params };
}

/**
 * Find corners in a stroke using angle change detection
 */
function findCorners(points: StrokePoint[]): StrokePoint[] {
  if (points.length < 10) return [];

  const corners: StrokePoint[] = [];
  const angleThreshold = Math.PI / 4; // 45 degrees
  const windowSize = 5;

  for (let i = windowSize; i < points.length - windowSize; i++) {
    const before = points[i - windowSize];
    const current = points[i];
    const after = points[i + windowSize];

    const angle1 = Math.atan2(current.y - before.y, current.x - before.x);
    const angle2 = Math.atan2(after.y - current.y, after.x - current.x);

    let angleDiff = Math.abs(angle2 - angle1);
    if (angleDiff > Math.PI) angleDiff = TAU - angleDiff;

    if (angleDiff > angleThreshold) {
      // Check not too close to previous corner
      if (corners.length === 0 ||
          Math.sqrt(Math.pow(current.x - corners[corners.length - 1].x, 2) +
                    Math.pow(current.y - corners[corners.length - 1].y, 2)) > 20) {
        corners.push(current);
      }
    }
  }

  return corners;
}

/**
 * Calculate average perpendicular deviation from line
 */
function calculateAverageDeviation(
  points: StrokePoint[],
  start: StrokePoint,
  end: StrokePoint
): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSq = dx * dx + dy * dy;

  if (lengthSq === 0) return 0;

  let totalDeviation = 0;

  for (const point of points) {
    const t = Math.max(0, Math.min(1,
      ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSq
    ));

    const projX = start.x + t * dx;
    const projY = start.y + t * dy;

    const deviation = Math.sqrt(
      Math.pow(point.x - projX, 2) + Math.pow(point.y - projY, 2)
    );
    totalDeviation += deviation;
  }

  return totalDeviation / points.length;
}

/**
 * Fit a circle to points using least squares
 */
function fitCircle(points: StrokePoint[]): { cx: number; cy: number; radius: number } | null {
  if (points.length < 3) return null;

  // Initial estimate: center of mass
  let cx = 0, cy = 0;
  for (const p of points) {
    cx += p.x;
    cy += p.y;
  }
  cx /= points.length;
  cy /= points.length;

  // Iterative refinement (simplified Levenberg-Marquardt)
  for (let iter = 0; iter < 10; iter++) {
    let sumX = 0, sumY = 0, sumR = 0;

    for (const p of points) {
      const dx = p.x - cx;
      const dy = p.y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 0.001) {
        sumX += p.x - dx / dist * sumR / points.length;
        sumY += p.y - dy / dist * sumR / points.length;
        sumR += dist;
      }
    }

    cx = sumX / points.length;
    cy = sumY / points.length;
  }

  // Calculate final radius
  let totalR = 0;
  for (const p of points) {
    totalR += Math.sqrt(Math.pow(p.x - cx, 2) + Math.pow(p.y - cy, 2));
  }
  const radius = totalR / points.length;

  return { cx, cy, radius };
}

/**
 * Analyze all strokes and return detected shapes
 */
export function analyzeStrokes(strokes: RawStroke[]): DetectedShape[] {
  return strokes.map(stroke => detectShape(stroke));
}
