/**
 * Path Simplification using Ramer-Douglas-Peucker Algorithm
 * Reduces stroke points while preserving shape
 */

import type { StrokePoint } from './types';

/**
 * Calculate perpendicular distance from point to line segment
 */
function perpendicularDistance(
  point: StrokePoint,
  lineStart: StrokePoint,
  lineEnd: StrokePoint
): number {
  const dx = lineEnd.x - lineStart.x;
  const dy = lineEnd.y - lineStart.y;

  // Handle zero-length line
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) {
    const px = point.x - lineStart.x;
    const py = point.y - lineStart.y;
    return Math.sqrt(px * px + py * py);
  }

  // Calculate perpendicular distance
  const t = Math.max(0, Math.min(1,
    ((point.x - lineStart.x) * dx + (point.y - lineStart.y) * dy) / lengthSq
  ));

  const projX = lineStart.x + t * dx;
  const projY = lineStart.y + t * dy;

  const distX = point.x - projX;
  const distY = point.y - projY;

  return Math.sqrt(distX * distX + distY * distY);
}

/**
 * Ramer-Douglas-Peucker simplification algorithm
 * @param points - Array of stroke points to simplify
 * @param epsilon - Maximum distance threshold for point removal
 * @returns Simplified array of points
 */
export function simplifyPath(
  points: StrokePoint[],
  epsilon: number = 2.0
): StrokePoint[] {
  if (points.length <= 2) {
    return points;
  }

  // Find point with maximum distance from line between first and last
  let maxDistance = 0;
  let maxIndex = 0;

  const first = points[0];
  const last = points[points.length - 1];

  for (let i = 1; i < points.length - 1; i++) {
    const distance = perpendicularDistance(points[i], first, last);
    if (distance > maxDistance) {
      maxDistance = distance;
      maxIndex = i;
    }
  }

  // If max distance is greater than epsilon, recursively simplify
  if (maxDistance > epsilon) {
    const left = simplifyPath(points.slice(0, maxIndex + 1), epsilon);
    const right = simplifyPath(points.slice(maxIndex), epsilon);

    // Combine, removing duplicate point at maxIndex
    return [...left.slice(0, -1), ...right];
  }

  // Otherwise, return just the endpoints
  return [first, last];
}

/**
 * Calculate total path length
 */
export function calculatePathLength(points: StrokePoint[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    length += Math.sqrt(dx * dx + dy * dy);
  }
  return length;
}

/**
 * Resample path to have evenly spaced points
 * @param points - Original points
 * @param spacing - Desired spacing between points
 */
export function resamplePath(
  points: StrokePoint[],
  spacing: number = 5.0
): StrokePoint[] {
  if (points.length < 2) return points;

  const result: StrokePoint[] = [points[0]];
  let accumulated = 0;
  let prevPoint = points[0];

  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - prevPoint.x;
    const dy = points[i].y - prevPoint.y;
    const segmentLength = Math.sqrt(dx * dx + dy * dy);

    accumulated += segmentLength;

    while (accumulated >= spacing) {
      const ratio = (accumulated - spacing) / segmentLength;
      const newPoint: StrokePoint = {
        x: points[i].x - dx * ratio,
        y: points[i].y - dy * ratio,
        pressure: points[i].pressure,
        timestamp: points[i].timestamp,
      };
      result.push(newPoint);
      accumulated -= spacing;
    }

    prevPoint = points[i];
  }

  // Always include the last point
  if (result.length > 0) {
    const lastResult = result[result.length - 1];
    const lastOriginal = points[points.length - 1];
    const dx = lastOriginal.x - lastResult.x;
    const dy = lastOriginal.y - lastResult.y;
    if (Math.sqrt(dx * dx + dy * dy) > spacing * 0.3) {
      result.push(lastOriginal);
    }
  }

  return result;
}
