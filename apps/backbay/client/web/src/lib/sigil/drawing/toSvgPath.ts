/**
 * SVG Path Conversion
 * Converts stroke points to SVG path data
 */

import type { StrokePoint, RawStroke, DrawingTool } from './types';
import type { SigilPath, SigilNode, Vector2 } from '../types';
import { simplifyPath } from './simplify';

/**
 * Convert Catmull-Rom spline to cubic Bezier curve
 * @param p0 - Control point before start
 * @param p1 - Start point
 * @param p2 - End point
 * @param p3 - Control point after end
 */
function catmullRomToBezier(
  p0: Vector2,
  p1: Vector2,
  p2: Vector2,
  p3: Vector2,
  tension: number = 0.5
): { c1: Vector2; c2: Vector2 } {
  const t = (1 - tension) / 6;

  return {
    c1: {
      x: p1.x + t * (p2.x - p0.x),
      y: p1.y + t * (p2.y - p0.y),
    },
    c2: {
      x: p2.x - t * (p3.x - p1.x),
      y: p2.y - t * (p3.y - p1.y),
    },
  };
}

/**
 * Convert brush stroke to smooth SVG path using Catmull-Rom to Bezier
 */
export function strokeToSmoothPath(
  points: StrokePoint[],
  epsilon: number = 1.5
): string {
  // Simplify first to reduce noise
  const simplified = simplifyPath(points, epsilon);

  if (simplified.length === 0) return '';
  if (simplified.length === 1) {
    return `M ${simplified[0].x.toFixed(2)} ${simplified[0].y.toFixed(2)}`;
  }
  if (simplified.length === 2) {
    return `M ${simplified[0].x.toFixed(2)} ${simplified[0].y.toFixed(2)} L ${simplified[1].x.toFixed(2)} ${simplified[1].y.toFixed(2)}`;
  }

  const pathParts: string[] = [];
  pathParts.push(`M ${simplified[0].x.toFixed(2)} ${simplified[0].y.toFixed(2)}`);

  // Generate smooth curves through points
  for (let i = 0; i < simplified.length - 1; i++) {
    const p0 = simplified[Math.max(0, i - 1)];
    const p1 = simplified[i];
    const p2 = simplified[i + 1];
    const p3 = simplified[Math.min(simplified.length - 1, i + 2)];

    const { c1, c2 } = catmullRomToBezier(p0, p1, p2, p3);

    pathParts.push(
      `C ${c1.x.toFixed(2)} ${c1.y.toFixed(2)}, ${c2.x.toFixed(2)} ${c2.y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`
    );
  }

  return pathParts.join(' ');
}

/**
 * Convert line tool stroke to straight SVG line
 */
export function strokeToLinePath(points: StrokePoint[]): string {
  if (points.length < 2) return '';

  const start = points[0];
  const end = points[points.length - 1];

  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} L ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

/**
 * Convert circle tool stroke to SVG circle path
 */
export function strokeToCirclePath(points: StrokePoint[]): string {
  if (points.length < 2) return '';

  const start = points[0];
  const end = points[points.length - 1];

  // Calculate center (start point) and radius (distance to end)
  const cx = start.x;
  const cy = start.y;
  const radius = Math.sqrt(
    Math.pow(end.x - start.x, 2) + Math.pow(end.y - start.y, 2)
  );

  if (radius < 1) return '';

  // SVG arc path for full circle
  return `M ${(cx - radius).toFixed(2)} ${cy.toFixed(2)} ` +
    `a ${radius.toFixed(2)} ${radius.toFixed(2)} 0 1 0 ${(radius * 2).toFixed(2)} 0 ` +
    `a ${radius.toFixed(2)} ${radius.toFixed(2)} 0 1 0 ${(-radius * 2).toFixed(2)} 0`;
}

/**
 * Convert arc tool stroke to SVG arc path
 */
export function strokeToArcPath(points: StrokePoint[]): string {
  if (points.length < 3) return strokeToLinePath(points);

  const start = points[0];
  const mid = points[Math.floor(points.length / 2)];
  const end = points[points.length - 1];

  // Calculate circle through three points
  const circle = circleThrough3Points(start, mid, end);

  if (!circle) {
    // Points are collinear, just draw a line
    return strokeToLinePath(points);
  }

  const { cx, cy, radius } = circle;

  // Calculate angles
  const startAngle = Math.atan2(start.y - cy, start.x - cx);
  const endAngle = Math.atan2(end.y - cy, end.x - cx);

  // Determine sweep direction based on mid point
  const midAngle = Math.atan2(mid.y - cy, mid.x - cx);
  const largeArc = Math.abs(endAngle - startAngle) > Math.PI ? 1 : 0;

  // Sweep direction
  let sweep = 1;
  if (startAngle < endAngle) {
    if (midAngle < startAngle || midAngle > endAngle) sweep = 0;
  } else {
    if (midAngle > startAngle || midAngle < endAngle) sweep = 0;
  }

  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} ` +
    `A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 ${largeArc} ${sweep} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

/**
 * Calculate circle passing through 3 points
 */
function circleThrough3Points(
  p1: StrokePoint,
  p2: StrokePoint,
  p3: StrokePoint
): { cx: number; cy: number; radius: number } | null {
  const ax = p1.x, ay = p1.y;
  const bx = p2.x, by = p2.y;
  const cx = p3.x, cy = p3.y;

  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));

  // Points are collinear
  if (Math.abs(d) < 0.0001) return null;

  const ux = ((ax * ax + ay * ay) * (by - cy) +
              (bx * bx + by * by) * (cy - ay) +
              (cx * cx + cy * cy) * (ay - by)) / d;
  const uy = ((ax * ax + ay * ay) * (cx - bx) +
              (bx * bx + by * by) * (ax - cx) +
              (cx * cx + cy * cy) * (bx - ax)) / d;

  const radius = Math.sqrt((ax - ux) ** 2 + (ay - uy) ** 2);

  return { cx: ux, cy: uy, radius };
}

/**
 * Convert raw stroke to SVG path based on tool type
 */
export function strokeToSvgPath(stroke: RawStroke): string {
  switch (stroke.tool) {
    case 'brush':
      return strokeToSmoothPath(stroke.points);
    case 'line':
      return strokeToLinePath(stroke.points);
    case 'circle':
      return strokeToCirclePath(stroke.points);
    case 'arc':
      return strokeToArcPath(stroke.points);
    default:
      return strokeToSmoothPath(stroke.points);
  }
}

/**
 * Convert raw strokes to SigilPath array
 */
export function strokesToSigilPaths(
  strokes: RawStroke[],
  baseDelay: number = 0
): SigilPath[] {
  return strokes.map((stroke, index) => {
    const pathType = getPathType(stroke.tool);
    return {
      id: `user-${stroke.id}`,
      d: strokeToSvgPath(stroke),
      type: pathType,
      strokeWidth: 1.5,
      delay: baseDelay + index * 100,
      duration: 300,
    };
  });
}

/**
 * Map drawing tool to sigil path type
 */
function getPathType(tool: DrawingTool): SigilPath['type'] {
  switch (tool) {
    case 'line': return 'line';
    case 'arc': return 'arc';
    case 'circle': return 'circle';
    case 'brush': return 'glyph';
    default: return 'glyph';
  }
}

/**
 * Extract junction nodes from stroke intersections
 */
export function extractJunctionNodes(strokes: RawStroke[]): SigilNode[] {
  const nodes: SigilNode[] = [];

  // Find endpoints and intersections
  strokes.forEach((stroke, strokeIndex) => {
    if (stroke.points.length < 2) return;

    // Add endpoint nodes for geometric tools
    if (stroke.tool !== 'brush') {
      const start = stroke.points[0];
      const end = stroke.points[stroke.points.length - 1];

      nodes.push({
        id: `node-${strokeIndex}-start`,
        position: { x: start.x, y: start.y },
        radius: 3,
        type: 'terminal',
      });

      // Only add end node if different from start (not a circle)
      const dist = Math.sqrt(
        Math.pow(end.x - start.x, 2) + Math.pow(end.y - start.y, 2)
      );
      if (dist > 5 || stroke.tool !== 'circle') {
        nodes.push({
          id: `node-${strokeIndex}-end`,
          position: { x: end.x, y: end.y },
          radius: 3,
          type: 'terminal',
        });
      }
    }
  });

  // Check for intersections between strokes
  for (let i = 0; i < strokes.length; i++) {
    for (let j = i + 1; j < strokes.length; j++) {
      const intersections = findStrokeIntersections(strokes[i], strokes[j]);
      intersections.forEach((point, idx) => {
        nodes.push({
          id: `node-intersection-${i}-${j}-${idx}`,
          position: point,
          radius: 4,
          type: 'junction',
          glow: true,
        });
      });
    }
  }

  return nodes;
}

/**
 * Find approximate intersections between two strokes
 */
function findStrokeIntersections(
  stroke1: RawStroke,
  stroke2: RawStroke
): Vector2[] {
  const intersections: Vector2[] = [];
  const threshold = 5; // Distance threshold for "intersection"

  for (const p1 of stroke1.points) {
    for (const p2 of stroke2.points) {
      const dist = Math.sqrt(
        Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2)
      );
      if (dist < threshold) {
        // Check if not too close to existing intersection
        const tooClose = intersections.some(i =>
          Math.sqrt(Math.pow(i.x - p1.x, 2) + Math.pow(i.y - p1.y, 2)) < threshold * 2
        );
        if (!tooClose) {
          intersections.push({ x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 });
        }
      }
    }
  }

  return intersections;
}
