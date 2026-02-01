/**
 * Sigil Geometry Generation
 * Core algorithm for creating sacred geometry patterns
 */

import { PRNG, createPRNG } from './prng';
import { seedToNumber } from './hash';
import type {
  SigilStyle,
  SigilGeometry,
  SigilPath,
  SigilNode,
  Vector2,
  SigilGenerationParams,
} from './types';

// Golden ratio
const PHI = 1.618033988749895;
const TAU = Math.PI * 2;

// Canvas dimensions (normalized, centered at 0,0)
const CANVAS_SIZE = 200;
const BASE_RADIUS = 80;

/**
 * Main sigil generation function
 */
export function generateSigilGeometry(params: SigilGenerationParams): SigilGeometry {
  const { intention, style, complexity, seed } = params;
  const seedNum = seed ? seedToNumber(seed) : seedToNumber(intention);
  const rng = createPRNG(seedNum);

  const paths: SigilPath[] = [];
  const nodes: SigilNode[] = [];

  // Complexity affects density
  const densityMultiplier = 0.5 + (complexity / 10) * 0.8;

  // Generate based on style
  switch (style) {
    case 'gothic':
      generateGothicSigil(rng, paths, nodes, complexity, densityMultiplier);
      break;
    case 'circuit':
      generateCircuitSigil(rng, paths, nodes, complexity, densityMultiplier);
      break;
    case 'runic':
      generateRunicSigil(rng, paths, nodes, complexity, densityMultiplier);
      break;
    case 'organic':
      generateOrganicSigil(rng, paths, nodes, complexity, densityMultiplier);
      break;
    // Extended styles - map to base generators with style-appropriate modifications
    case 'crystalline':
      // Sharp, geometric, ice-like - use circuit base
      generateCircuitSigil(rng, paths, nodes, complexity, densityMultiplier);
      break;
    case 'abyssal':
      // Deep, dark, void-like - use gothic base with heavier density
      generateGothicSigil(rng, paths, nodes, complexity, densityMultiplier * 1.2);
      break;
    case 'celestial':
      // Heavenly, radiant, flowing - use organic base
      generateOrganicSigil(rng, paths, nodes, complexity, densityMultiplier);
      break;
    case 'spectral':
      // Ghostly, ethereal - use runic base
      generateRunicSigil(rng, paths, nodes, complexity, densityMultiplier * 0.8);
      break;
  }

  // Add animation timing
  assignAnimationTiming(paths, nodes);

  return {
    paths,
    nodes,
    bounds: {
      width: CANVAS_SIZE,
      height: CANVAS_SIZE,
      center: { x: 0, y: 0 },
    },
    baseRadius: BASE_RADIUS,
  };
}

/**
 * Gothic Style: Cathedral rose windows, ornate curves
 */
function generateGothicSigil(
  rng: PRNG,
  paths: SigilPath[],
  nodes: SigilNode[],
  complexity: number,
  density: number
): void {
  // Outer ring
  if (rng.bool(0.7)) {
    paths.push(createCircle('outer-ring', 0, 0, BASE_RADIUS * 0.95, 'circle'));
  }

  // Inner concentric circles
  const concentricCount = rng.int(1, Math.floor(2 + complexity / 4));
  for (let i = 0; i < concentricCount; i++) {
    const radius = BASE_RADIUS * (0.3 + (i * 0.2));
    paths.push(createCircle(`concentric-${i}`, 0, 0, radius, 'circle'));
  }

  // Primary shape (polygon)
  const sides = rng.pick([3, 4, 5, 6, 8]);
  const primaryRadius = BASE_RADIUS * 0.7;
  const rotation = rng.range(0, TAU / sides);

  paths.push(createPolygon('primary', 0, 0, primaryRadius, sides, rotation));

  // Secondary inverted polygon
  if (complexity > 4 && rng.bool(0.6)) {
    const innerRadius = primaryRadius * 0.5;
    paths.push(createPolygon('secondary', 0, 0, innerRadius, sides, rotation + TAU / (sides * 2)));
  }

  // Radial lines from center
  const rayCount = rng.int(4, 8 + Math.floor(complexity / 2));
  for (let i = 0; i < rayCount; i++) {
    const angle = (TAU / rayCount) * i + rng.range(-0.05, 0.05);
    const innerR = BASE_RADIUS * rng.range(0.1, 0.3);
    const outerR = BASE_RADIUS * rng.range(0.6, 0.9);

    paths.push(createLine(
      `ray-${i}`,
      Math.cos(angle) * innerR,
      Math.sin(angle) * innerR,
      Math.cos(angle) * outerR,
      Math.sin(angle) * outerR
    ));

    // Node at ray end
    if (rng.bool(0.5)) {
      nodes.push({
        id: `node-ray-${i}`,
        position: { x: Math.cos(angle) * outerR, y: Math.sin(angle) * outerR },
        radius: 2 + complexity * 0.3,
        type: 'junction',
        glow: rng.bool(0.3),
      });
    }
  }

  // Decorative arcs (rose window style)
  if (complexity > 5) {
    const arcCount = rng.int(3, 6);
    for (let i = 0; i < arcCount; i++) {
      const angle = (TAU / arcCount) * i;
      const radius = BASE_RADIUS * 0.6;
      const arcLength = TAU / (arcCount * 2);

      paths.push(createArc(`arc-${i}`, 0, 0, radius, angle - arcLength / 2, angle + arcLength / 2));
    }
  }

  // Central element
  if (rng.bool(0.4)) {
    paths.push(createCircle('center-dot', 0, 0, 4 + complexity, 'glyph'));
  }
}

/**
 * Circuit Style: PCB traces, 90° angles
 */
function generateCircuitSigil(
  rng: PRNG,
  paths: SigilPath[],
  nodes: SigilNode[],
  complexity: number,
  density: number
): void {
  // Grid-based generation
  const gridSize = 8 + Math.floor(complexity / 2);
  const cellSize = (BASE_RADIUS * 2) / gridSize;

  // Generate trace paths
  const traceCount = 4 + Math.floor(complexity * 1.5);

  for (let t = 0; t < traceCount; t++) {
    const points: Vector2[] = [];
    let x = rng.int(-gridSize / 2, gridSize / 2) * cellSize;
    let y = rng.int(-gridSize / 2, gridSize / 2) * cellSize;

    points.push({ x, y });

    const segmentCount = rng.int(3, 6 + Math.floor(complexity / 2));
    for (let s = 0; s < segmentCount; s++) {
      // Only move in cardinal directions (90° angles)
      const direction = rng.pick(['up', 'down', 'left', 'right']);
      const distance = rng.int(1, 4) * cellSize;

      switch (direction) {
        case 'up': y -= distance; break;
        case 'down': y += distance; break;
        case 'left': x -= distance; break;
        case 'right': x += distance; break;
      }

      // Clamp to bounds
      x = Math.max(-BASE_RADIUS, Math.min(BASE_RADIUS, x));
      y = Math.max(-BASE_RADIUS, Math.min(BASE_RADIUS, y));

      points.push({ x, y });
    }

    paths.push(createPolyline(`trace-${t}`, points));

    // Add nodes at corners
    points.forEach((p, i) => {
      if (i > 0 && i < points.length - 1 && rng.bool(0.4)) {
        nodes.push({
          id: `node-trace-${t}-${i}`,
          position: p,
          radius: 3,
          type: 'junction',
        });
      }
    });
  }

  // Terminal nodes (larger, at endpoints)
  const terminalCount = rng.int(3, 6);
  for (let i = 0; i < terminalCount; i++) {
    const angle = (TAU / terminalCount) * i + rng.range(-0.2, 0.2);
    const dist = BASE_RADIUS * rng.range(0.5, 0.85);

    // Snap to grid
    const x = Math.round((Math.cos(angle) * dist) / cellSize) * cellSize;
    const y = Math.round((Math.sin(angle) * dist) / cellSize) * cellSize;

    nodes.push({
      id: `terminal-${i}`,
      position: { x, y },
      radius: 5 + complexity * 0.5,
      type: 'terminal',
      glow: true,
    });
  }

  // Outer frame (square)
  const frameSize = BASE_RADIUS * 0.9;
  paths.push(createRect('frame', -frameSize, -frameSize, frameSize * 2, frameSize * 2));

  // Center chip
  if (complexity > 4) {
    const chipSize = BASE_RADIUS * 0.2;
    paths.push(createRect('chip', -chipSize, -chipSize, chipSize * 2, chipSize * 2));
  }
}

/**
 * Runic Style: Angular, sparse, bind-runes
 */
function generateRunicSigil(
  rng: PRNG,
  paths: SigilPath[],
  nodes: SigilNode[],
  complexity: number,
  density: number
): void {
  // Vertical spine
  const spineHeight = BASE_RADIUS * 1.6;
  paths.push(createLine('spine', 0, -spineHeight / 2, 0, spineHeight / 2));

  // Cross bars
  const barCount = rng.int(2, 4 + Math.floor(complexity / 3));
  for (let i = 0; i < barCount; i++) {
    const y = -spineHeight / 2 + (spineHeight / (barCount + 1)) * (i + 1);
    const width = BASE_RADIUS * rng.range(0.4, 0.8);
    const offset = rng.range(-0.2, 0.2) * width;

    paths.push(createLine(`bar-${i}`, -width / 2 + offset, y, width / 2 + offset, y));

    // Intersection nodes
    nodes.push({
      id: `node-bar-${i}`,
      position: { x: 0, y },
      radius: 3,
      type: 'junction',
    });
  }

  // Diagonal strokes (rune arms)
  const armCount = rng.int(2, 4 + Math.floor(complexity / 2));
  for (let i = 0; i < armCount; i++) {
    const startY = rng.range(-spineHeight / 2, spineHeight / 2);
    const angle = rng.pick([Math.PI / 4, -Math.PI / 4, Math.PI / 3, -Math.PI / 3]);
    const length = BASE_RADIUS * rng.range(0.3, 0.6);

    paths.push(createLine(
      `arm-${i}`,
      0,
      startY,
      Math.cos(angle) * length,
      startY + Math.sin(angle) * length
    ));
  }

  // Terminal marks (dots at ends)
  if (complexity > 5) {
    nodes.push({
      id: 'terminal-top',
      position: { x: 0, y: -spineHeight / 2 },
      radius: 4,
      type: 'terminal',
    });
    nodes.push({
      id: 'terminal-bottom',
      position: { x: 0, y: spineHeight / 2 },
      radius: 4,
      type: 'terminal',
    });
  }

  // Binding circle (optional)
  if (rng.bool(0.4) && complexity > 6) {
    paths.push(createCircle('bind-circle', 0, 0, BASE_RADIUS * 0.8, 'circle'));
  }
}

/**
 * Organic Style: Flowing curves, Fibonacci, nature
 */
function generateOrganicSigil(
  rng: PRNG,
  paths: SigilPath[],
  nodes: SigilNode[],
  complexity: number,
  density: number
): void {
  // Golden spiral
  if (rng.bool(0.6)) {
    paths.push(createGoldenSpiral('spiral', complexity));
  }

  // Petal/flower arrangement
  const petalCount = rng.pick([5, 6, 8]); // Fibonacci-adjacent
  const petalRadius = BASE_RADIUS * 0.6;

  for (let i = 0; i < petalCount; i++) {
    const angle = (TAU / petalCount) * i;
    const cx = Math.cos(angle) * petalRadius * 0.4;
    const cy = Math.sin(angle) * petalRadius * 0.4;

    // Petal as ellipse-ish curve
    paths.push(createPetal(`petal-${i}`, cx, cy, angle, petalRadius * 0.5, complexity));

    // Node at petal tip
    const tipDist = petalRadius * 0.8;
    nodes.push({
      id: `node-petal-${i}`,
      position: {
        x: Math.cos(angle) * tipDist,
        y: Math.sin(angle) * tipDist,
      },
      radius: 2 + complexity * 0.2,
      type: 'junction',
      glow: rng.bool(0.2),
    });
  }

  // Central seed
  paths.push(createCircle('seed', 0, 0, 8 + complexity, 'glyph'));

  // Outer life ring
  if (complexity > 4) {
    paths.push(createCircle('life-ring', 0, 0, BASE_RADIUS * 0.9, 'circle'));
  }

  // Flowing connectors
  const connectorCount = rng.int(2, 4);
  for (let i = 0; i < connectorCount; i++) {
    const startAngle = rng.range(0, TAU);
    const endAngle = startAngle + rng.range(TAU / 4, TAU / 2);

    paths.push(createFlowingCurve(
      `flow-${i}`,
      startAngle,
      endAngle,
      BASE_RADIUS * rng.range(0.4, 0.7),
      rng
    ));
  }
}

// ─────────────────────────────────────────────────────────────
// Path Creation Helpers
// ─────────────────────────────────────────────────────────────

function createCircle(
  id: string,
  cx: number,
  cy: number,
  r: number,
  type: SigilPath['type'] = 'circle'
): SigilPath {
  // SVG circle as path
  return {
    id,
    d: `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${r * 2} 0 a ${r} ${r} 0 1 0 ${-r * 2} 0`,
    type,
    strokeWidth: type === 'glyph' ? 0 : 1.5,
  };
}

function createLine(
  id: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): SigilPath {
  return {
    id,
    d: `M ${x1} ${y1} L ${x2} ${y2}`,
    type: 'line',
    strokeWidth: 1.5,
  };
}

function createPolygon(
  id: string,
  cx: number,
  cy: number,
  radius: number,
  sides: number,
  rotation = 0
): SigilPath {
  const points: string[] = [];

  for (let i = 0; i < sides; i++) {
    const angle = (TAU / sides) * i + rotation - TAU / 4; // Start from top
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    points.push(i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`);
  }
  points.push('Z');

  return {
    id,
    d: points.join(' '),
    type: 'glyph',
    strokeWidth: 1.5,
  };
}

function createRect(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): SigilPath {
  return {
    id,
    d: `M ${x} ${y} L ${x + width} ${y} L ${x + width} ${y + height} L ${x} ${y + height} Z`,
    type: 'glyph',
    strokeWidth: 1.5,
  };
}

function createPolyline(id: string, points: Vector2[]): SigilPath {
  const d = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');

  return {
    id,
    d,
    type: 'line',
    strokeWidth: 1.5,
  };
}

function createArc(
  id: string,
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number
): SigilPath {
  const start = {
    x: cx + Math.cos(startAngle) * radius,
    y: cy + Math.sin(startAngle) * radius,
  };
  const end = {
    x: cx + Math.cos(endAngle) * radius,
    y: cy + Math.sin(endAngle) * radius,
  };

  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;

  return {
    id,
    d: `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x} ${end.y}`,
    type: 'arc',
    strokeWidth: 1.5,
  };
}

function createGoldenSpiral(id: string, complexity: number): SigilPath {
  const points: string[] = [];
  const turns = 2 + complexity / 4;
  const steps = Math.floor(turns * 32);

  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * turns * TAU;
    const r = 5 * Math.pow(PHI, t / TAU) * 0.8;

    if (r > BASE_RADIUS) break;

    const x = Math.cos(t) * r;
    const y = Math.sin(t) * r;

    points.push(i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`);
  }

  return {
    id,
    d: points.join(' '),
    type: 'glyph',
    strokeWidth: 1.5,
  };
}

function createPetal(
  id: string,
  cx: number,
  cy: number,
  angle: number,
  size: number,
  complexity: number
): SigilPath {
  // Quadratic bezier petal
  const tipX = cx + Math.cos(angle) * size;
  const tipY = cy + Math.sin(angle) * size;

  const perpAngle1 = angle + Math.PI / 2;
  const perpAngle2 = angle - Math.PI / 2;
  const width = size * 0.4;

  const p1x = cx + Math.cos(perpAngle1) * width * 0.3;
  const p1y = cy + Math.sin(perpAngle1) * width * 0.3;
  const p2x = cx + Math.cos(perpAngle2) * width * 0.3;
  const p2y = cy + Math.sin(perpAngle2) * width * 0.3;

  const ctrl1x = (p1x + tipX) / 2 + Math.cos(perpAngle1) * width * 0.5;
  const ctrl1y = (p1y + tipY) / 2 + Math.sin(perpAngle1) * width * 0.5;
  const ctrl2x = (p2x + tipX) / 2 + Math.cos(perpAngle2) * width * 0.5;
  const ctrl2y = (p2y + tipY) / 2 + Math.sin(perpAngle2) * width * 0.5;

  return {
    id,
    d: `M ${cx} ${cy} Q ${ctrl1x} ${ctrl1y} ${tipX} ${tipY} Q ${ctrl2x} ${ctrl2y} ${cx} ${cy}`,
    type: 'glyph',
    strokeWidth: 1,
  };
}

function createFlowingCurve(
  id: string,
  startAngle: number,
  endAngle: number,
  radius: number,
  rng: PRNG
): SigilPath {
  const startR = radius * rng.range(0.8, 1.2);
  const endR = radius * rng.range(0.8, 1.2);

  const start = {
    x: Math.cos(startAngle) * startR,
    y: Math.sin(startAngle) * startR,
  };
  const end = {
    x: Math.cos(endAngle) * endR,
    y: Math.sin(endAngle) * endR,
  };

  // Control point creates the curve
  const midAngle = (startAngle + endAngle) / 2;
  const ctrlR = radius * rng.range(1.2, 1.8);
  const ctrl = {
    x: Math.cos(midAngle) * ctrlR,
    y: Math.sin(midAngle) * ctrlR,
  };

  return {
    id,
    d: `M ${start.x} ${start.y} Q ${ctrl.x} ${ctrl.y} ${end.x} ${end.y}`,
    type: 'arc',
    strokeWidth: 1.5,
  };
}

// ─────────────────────────────────────────────────────────────
// Animation Timing
// ─────────────────────────────────────────────────────────────

function assignAnimationTiming(paths: SigilPath[], nodes: SigilNode[]): void {
  const totalDuration = 3000; // 3 seconds total
  const pathCount = paths.length;
  const nodeCount = nodes.length;

  // Paths draw in sequence with overlap
  const pathDuration = 400;
  const pathOverlap = 0.6; // 60% overlap

  paths.forEach((path, i) => {
    path.delay = i * pathDuration * (1 - pathOverlap);
    path.duration = pathDuration;
  });

  // Nodes fade in after paths start
  const nodeStartDelay = pathCount > 0 ? (paths[Math.floor(pathCount / 2)]?.delay ?? 500) : 500;
  const nodeDuration = 300;

  nodes.forEach((node, i) => {
    // Distribute node appearances
    const nodeDelay = nodeStartDelay + (i / nodeCount) * 800;
    (node as any).delay = nodeDelay;
    (node as any).duration = nodeDuration;
  });
}
