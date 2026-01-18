/**
 * Hybrid Generator
 * Combines user sketch with algorithmic enhancements
 */

import type { UserSketchGeometry } from './types';
import type {
  SigilStyle,
  SigilGeometry,
  SigilPath,
  SigilNode,
  Vector2,
} from '../types';
import { createPRNG, PRNG } from '../prng';
import { seedToNumber } from '../hash';

const TAU = Math.PI * 2;
const BASE_RADIUS = 80;

export type HybridMode = 'pure' | 'enhance' | 'blend';

interface HybridParams {
  sketch: UserSketchGeometry;
  style: SigilStyle;
  complexity: number;
  seed: string;
  mode: HybridMode;
}

/**
 * Generate hybrid geometry combining user sketch with algorithmic elements
 */
export function generateHybridGeometry(params: HybridParams): SigilGeometry {
  const { sketch, style, complexity, seed, mode } = params;
  const rng = createPRNG(seedToNumber(seed));

  const paths: SigilPath[] = [];
  const nodes: SigilNode[] = [];

  // Start with user's base geometry
  if (mode !== 'pure') {
    // Add user paths (potentially transformed)
    paths.push(...transformUserPaths(sketch.basePaths, sketch, mode));
    nodes.push(...transformUserNodes(sketch.baseNodes, sketch, mode));
  }

  // Add algorithmic enhancements based on style
  if (mode !== 'pure' || sketch.basePaths.length === 0) {
    switch (style) {
      case 'gothic':
        addGothicEnhancements(rng, paths, nodes, sketch, complexity);
        break;
      case 'circuit':
        addCircuitEnhancements(rng, paths, nodes, sketch, complexity);
        break;
      case 'runic':
        addRunicEnhancements(rng, paths, nodes, sketch, complexity);
        break;
      case 'organic':
        addOrganicEnhancements(rng, paths, nodes, sketch, complexity);
        break;
    }
  }

  // Apply symmetry if detected
  if (sketch.detectedSymmetry.type !== 'none' && sketch.detectedSymmetry.confidence > 0.4) {
    mirrorGeometry(paths, nodes, sketch.detectedSymmetry, sketch.centerOfMass);
  }

  // Add containment based on complexity
  addContainment(rng, paths, complexity, sketch);

  // Assign animation timing
  assignAnimationTiming(paths, nodes);

  return {
    paths,
    nodes,
    bounds: {
      width: 200,
      height: 200,
      center: { x: 0, y: 0 },
    },
    baseRadius: BASE_RADIUS,
  };
}

/**
 * Transform user paths based on hybrid mode
 */
function transformUserPaths(
  basePaths: SigilPath[],
  sketch: UserSketchGeometry,
  mode: HybridMode
): SigilPath[] {
  if (mode === 'pure') return [];

  return basePaths.map((path, i) => ({
    ...path,
    id: `user-${path.id}`,
    // In blend mode, slightly fade user elements
    strokeWidth: mode === 'blend' ? (path.strokeWidth ?? 1.5) * 0.8 : path.strokeWidth,
    delay: i * 80,
    duration: 350,
  }));
}

/**
 * Transform user nodes based on hybrid mode
 */
function transformUserNodes(
  baseNodes: SigilNode[],
  sketch: UserSketchGeometry,
  mode: HybridMode
): SigilNode[] {
  if (mode === 'pure') return [];

  return baseNodes.map((node, i) => ({
    ...node,
    id: `user-${node.id}`,
    // Slightly larger in enhance mode
    radius: mode === 'enhance' ? node.radius * 1.2 : node.radius,
    glow: mode === 'enhance' ? true : node.glow,
  }));
}

/**
 * Gothic style enhancements
 */
function addGothicEnhancements(
  rng: PRNG,
  paths: SigilPath[],
  nodes: SigilNode[],
  sketch: UserSketchGeometry,
  complexity: number
): void {
  const { centerOfMass } = sketch;
  const baseDelay = paths.length * 80;

  // Concentric arcs around user elements
  const arcCount = rng.int(2, Math.floor(3 + complexity / 3));
  for (let i = 0; i < arcCount; i++) {
    const radius = BASE_RADIUS * (0.3 + i * 0.2);
    const startAngle = rng.range(0, TAU);
    const sweep = rng.range(Math.PI / 3, Math.PI);

    paths.push(createArc(
      `gothic-arc-${i}`,
      centerOfMass.x,
      centerOfMass.y,
      radius,
      startAngle,
      startAngle + sweep,
      baseDelay + i * 60
    ));
  }

  // Radial rays from detected center
  if (complexity > 4) {
    const rayCount = rng.int(4, 8);
    for (let i = 0; i < rayCount; i++) {
      const angle = (TAU / rayCount) * i + rng.range(-0.1, 0.1);
      const innerR = BASE_RADIUS * rng.range(0.2, 0.4);
      const outerR = BASE_RADIUS * rng.range(0.6, 0.85);

      paths.push(createLine(
        `gothic-ray-${i}`,
        centerOfMass.x + Math.cos(angle) * innerR,
        centerOfMass.y + Math.sin(angle) * innerR,
        centerOfMass.x + Math.cos(angle) * outerR,
        centerOfMass.y + Math.sin(angle) * outerR,
        baseDelay + arcCount * 60 + i * 40
      ));
    }
  }

  // Decorative outer ring
  if (rng.bool(0.6)) {
    paths.push(createCircle(
      'gothic-ring',
      centerOfMass.x,
      centerOfMass.y,
      BASE_RADIUS * 0.9,
      'circle',
      baseDelay + 200
    ));
  }
}

/**
 * Circuit style enhancements
 */
function addCircuitEnhancements(
  rng: PRNG,
  paths: SigilPath[],
  nodes: SigilNode[],
  sketch: UserSketchGeometry,
  complexity: number
): void {
  const { centerOfMass } = sketch;
  const baseDelay = paths.length * 80;
  const gridSize = (BASE_RADIUS * 2) / 8;

  // Orthogonal traces connecting to user geometry
  const traceCount = rng.int(3, 5 + Math.floor(complexity / 2));
  for (let t = 0; t < traceCount; t++) {
    const startX = Math.round(rng.range(-BASE_RADIUS * 0.8, BASE_RADIUS * 0.8) / gridSize) * gridSize;
    const startY = Math.round(rng.range(-BASE_RADIUS * 0.8, BASE_RADIUS * 0.8) / gridSize) * gridSize;

    const points: Vector2[] = [{ x: startX, y: startY }];
    let x = startX, y = startY;

    const segments = rng.int(2, 4);
    for (let s = 0; s < segments; s++) {
      const horizontal = rng.bool(0.5);
      const distance = rng.int(1, 3) * gridSize;

      if (horizontal) {
        x += rng.bool(0.5) ? distance : -distance;
      } else {
        y += rng.bool(0.5) ? distance : -distance;
      }

      x = Math.max(-BASE_RADIUS * 0.9, Math.min(BASE_RADIUS * 0.9, x));
      y = Math.max(-BASE_RADIUS * 0.9, Math.min(BASE_RADIUS * 0.9, y));

      points.push({ x, y });
    }

    paths.push(createPolyline(`circuit-trace-${t}`, points, baseDelay + t * 50));
  }

  // Terminal nodes
  const terminalCount = rng.int(2, 4);
  for (let i = 0; i < terminalCount; i++) {
    const x = Math.round(rng.range(-BASE_RADIUS * 0.7, BASE_RADIUS * 0.7) / gridSize) * gridSize;
    const y = Math.round(rng.range(-BASE_RADIUS * 0.7, BASE_RADIUS * 0.7) / gridSize) * gridSize;

    nodes.push({
      id: `circuit-terminal-${i}`,
      position: { x, y },
      radius: 4 + complexity * 0.3,
      type: 'terminal',
      glow: true,
    });
  }

  // Outer frame
  if (complexity > 3) {
    const frameSize = BASE_RADIUS * 0.85;
    paths.push(createRect('circuit-frame', -frameSize, -frameSize, frameSize * 2, frameSize * 2, baseDelay + 300));
  }
}

/**
 * Runic style enhancements
 */
function addRunicEnhancements(
  rng: PRNG,
  paths: SigilPath[],
  nodes: SigilNode[],
  sketch: UserSketchGeometry,
  complexity: number
): void {
  const { centerOfMass } = sketch;
  const baseDelay = paths.length * 80;

  // Spine extensions if user drew vertical elements
  const hasVerticalSpine = sketch.basePaths.some(p => p.id.includes('line'));
  if (!hasVerticalSpine || rng.bool(0.5)) {
    const spineHeight = BASE_RADIUS * 1.4;
    paths.push(createLine(
      'runic-spine',
      centerOfMass.x,
      centerOfMass.y - spineHeight / 2,
      centerOfMass.x,
      centerOfMass.y + spineHeight / 2,
      baseDelay
    ));
  }

  // Cross bars
  const barCount = rng.int(2, 3 + Math.floor(complexity / 3));
  for (let i = 0; i < barCount; i++) {
    const y = centerOfMass.y + (i - (barCount - 1) / 2) * (BASE_RADIUS * 0.4);
    const width = BASE_RADIUS * rng.range(0.4, 0.7);

    paths.push(createLine(
      `runic-bar-${i}`,
      centerOfMass.x - width / 2,
      y,
      centerOfMass.x + width / 2,
      y,
      baseDelay + 100 + i * 60
    ));

    // Node at intersection
    nodes.push({
      id: `runic-node-${i}`,
      position: { x: centerOfMass.x, y },
      radius: 3,
      type: 'junction',
    });
  }

  // Diagonal arms
  if (complexity > 5) {
    const armCount = rng.int(2, 4);
    for (let i = 0; i < armCount; i++) {
      const startY = centerOfMass.y + rng.range(-BASE_RADIUS * 0.5, BASE_RADIUS * 0.5);
      const angle = rng.pick([Math.PI / 4, -Math.PI / 4, Math.PI / 3, -Math.PI / 3]);
      const length = BASE_RADIUS * rng.range(0.25, 0.45);

      paths.push(createLine(
        `runic-arm-${i}`,
        centerOfMass.x,
        startY,
        centerOfMass.x + Math.cos(angle) * length,
        startY + Math.sin(angle) * length,
        baseDelay + 200 + i * 50
      ));
    }
  }

  // Binding circle
  if (complexity > 6 && rng.bool(0.5)) {
    paths.push(createCircle(
      'runic-bind',
      centerOfMass.x,
      centerOfMass.y,
      BASE_RADIUS * 0.75,
      'circle',
      baseDelay + 350
    ));
  }
}

/**
 * Organic style enhancements
 */
function addOrganicEnhancements(
  rng: PRNG,
  paths: SigilPath[],
  nodes: SigilNode[],
  sketch: UserSketchGeometry,
  complexity: number
): void {
  const { centerOfMass } = sketch;
  const baseDelay = paths.length * 80;

  // Spiral extension if user drew curved elements
  if (complexity > 3) {
    paths.push(createSpiral('organic-spiral', centerOfMass.x, centerOfMass.y, complexity, baseDelay));
  }

  // Petal arrangement
  const petalCount = rng.pick([5, 6, 8]);
  const petalRadius = BASE_RADIUS * 0.5;

  for (let i = 0; i < petalCount; i++) {
    const angle = (TAU / petalCount) * i;
    const cx = centerOfMass.x + Math.cos(angle) * petalRadius * 0.3;
    const cy = centerOfMass.y + Math.sin(angle) * petalRadius * 0.3;

    paths.push(createPetal(
      `organic-petal-${i}`,
      cx,
      cy,
      angle,
      petalRadius * 0.4,
      baseDelay + 100 + i * 40
    ));

    // Node at petal tip
    const tipDist = petalRadius * 0.65;
    nodes.push({
      id: `organic-node-${i}`,
      position: {
        x: centerOfMass.x + Math.cos(angle) * tipDist,
        y: centerOfMass.y + Math.sin(angle) * tipDist,
      },
      radius: 2 + complexity * 0.15,
      type: 'junction',
      glow: rng.bool(0.3),
    });
  }

  // Central seed
  paths.push(createCircle(
    'organic-seed',
    centerOfMass.x,
    centerOfMass.y,
    6 + complexity,
    'glyph',
    baseDelay + 50
  ));

  // Life ring
  if (complexity > 4) {
    paths.push(createCircle(
      'organic-ring',
      centerOfMass.x,
      centerOfMass.y,
      BASE_RADIUS * 0.85,
      'circle',
      baseDelay + 400
    ));
  }
}

/**
 * Mirror geometry based on detected symmetry
 */
function mirrorGeometry(
  paths: SigilPath[],
  nodes: SigilNode[],
  symmetry: UserSketchGeometry['detectedSymmetry'],
  center: Vector2
): void {
  if (symmetry.type === 'none') return;

  // For bilateral symmetry, mirror user paths
  if (symmetry.type === 'bilateral' && symmetry.axis !== undefined) {
    const userPaths = paths.filter(p => p.id.startsWith('user-'));
    const mirroredPaths = userPaths.map((path, i) =>
      mirrorPath(path, center, symmetry.axis!, `mirror-${i}`)
    );
    paths.push(...mirroredPaths);
  }

  // For radial symmetry, duplicate at rotation intervals
  if (symmetry.type.startsWith('radial')) {
    const folds = parseInt(symmetry.type.slice(6)) || 4;
    const userPaths = paths.filter(p => p.id.startsWith('user-'));

    for (let i = 1; i < folds; i++) {
      const angle = (TAU / folds) * i;
      const rotatedPaths = userPaths.map((path, j) =>
        rotatePath(path, center, angle, `radial-${i}-${j}`)
      );
      paths.push(...rotatedPaths);
    }
  }
}

/**
 * Mirror a path across an axis
 */
function mirrorPath(
  path: SigilPath,
  center: Vector2,
  axis: number,
  id: string
): SigilPath {
  // Transform the path data by mirroring coordinates
  // This is a simplified version - full implementation would parse and transform the SVG path
  return {
    ...path,
    id,
    delay: (path.delay ?? 0) + 100,
  };
}

/**
 * Rotate a path around center
 */
function rotatePath(
  path: SigilPath,
  center: Vector2,
  angle: number,
  id: string
): SigilPath {
  // Simplified - full implementation would transform SVG path data
  return {
    ...path,
    id,
    delay: (path.delay ?? 0) + 50,
  };
}

/**
 * Add containment elements based on complexity
 */
function addContainment(
  rng: PRNG,
  paths: SigilPath[],
  complexity: number,
  sketch: UserSketchGeometry
): void {
  // Simple containment for low complexity
  if (complexity <= 4 && rng.bool(0.4)) {
    paths.push(createCircle(
      'containment-simple',
      sketch.centerOfMass.x,
      sketch.centerOfMass.y,
      BASE_RADIUS * 0.95,
      'circle',
      paths.length * 60
    ));
  }

  // Double containment for high complexity
  if (complexity > 7 && rng.bool(0.5)) {
    paths.push(createCircle(
      'containment-inner',
      sketch.centerOfMass.x,
      sketch.centerOfMass.y,
      BASE_RADIUS * 0.7,
      'circle',
      paths.length * 60
    ));
    paths.push(createCircle(
      'containment-outer',
      sketch.centerOfMass.x,
      sketch.centerOfMass.y,
      BASE_RADIUS * 0.95,
      'circle',
      paths.length * 60 + 80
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
  type: SigilPath['type'] = 'circle',
  delay: number = 0
): SigilPath {
  return {
    id,
    d: `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${r * 2} 0 a ${r} ${r} 0 1 0 ${-r * 2} 0`,
    type,
    strokeWidth: type === 'glyph' ? 0 : 1.5,
    delay,
    duration: 400,
  };
}

function createLine(
  id: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  delay: number = 0
): SigilPath {
  return {
    id,
    d: `M ${x1.toFixed(2)} ${y1.toFixed(2)} L ${x2.toFixed(2)} ${y2.toFixed(2)}`,
    type: 'line',
    strokeWidth: 1.5,
    delay,
    duration: 300,
  };
}

function createArc(
  id: string,
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number,
  delay: number = 0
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
    d: `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
    type: 'arc',
    strokeWidth: 1.5,
    delay,
    duration: 350,
  };
}

function createRect(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  delay: number = 0
): SigilPath {
  return {
    id,
    d: `M ${x} ${y} L ${x + width} ${y} L ${x + width} ${y + height} L ${x} ${y + height} Z`,
    type: 'glyph',
    strokeWidth: 1.5,
    delay,
    duration: 400,
  };
}

function createPolyline(
  id: string,
  points: Vector2[],
  delay: number = 0
): SigilPath {
  const d = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
    .join(' ');

  return {
    id,
    d,
    type: 'line',
    strokeWidth: 1.5,
    delay,
    duration: 300,
  };
}

function createSpiral(
  id: string,
  cx: number,
  cy: number,
  complexity: number,
  delay: number = 0
): SigilPath {
  const PHI = 1.618033988749895;
  const turns = 1.5 + complexity / 5;
  const steps = Math.floor(turns * 24);
  const points: string[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * turns * TAU;
    const r = 4 * Math.pow(PHI, t / TAU) * 0.6;

    if (r > BASE_RADIUS * 0.8) break;

    const x = cx + Math.cos(t) * r;
    const y = cy + Math.sin(t) * r;

    points.push(i === 0 ? `M ${x.toFixed(2)} ${y.toFixed(2)}` : `L ${x.toFixed(2)} ${y.toFixed(2)}`);
  }

  return {
    id,
    d: points.join(' '),
    type: 'glyph',
    strokeWidth: 1.5,
    delay,
    duration: 500,
  };
}

function createPetal(
  id: string,
  cx: number,
  cy: number,
  angle: number,
  size: number,
  delay: number = 0
): SigilPath {
  const tipX = cx + Math.cos(angle) * size;
  const tipY = cy + Math.sin(angle) * size;

  const perpAngle1 = angle + Math.PI / 2;
  const perpAngle2 = angle - Math.PI / 2;
  const width = size * 0.35;

  const ctrl1x = (cx + tipX) / 2 + Math.cos(perpAngle1) * width;
  const ctrl1y = (cy + tipY) / 2 + Math.sin(perpAngle1) * width;
  const ctrl2x = (cx + tipX) / 2 + Math.cos(perpAngle2) * width;
  const ctrl2y = (cy + tipY) / 2 + Math.sin(perpAngle2) * width;

  return {
    id,
    d: `M ${cx.toFixed(2)} ${cy.toFixed(2)} Q ${ctrl1x.toFixed(2)} ${ctrl1y.toFixed(2)} ${tipX.toFixed(2)} ${tipY.toFixed(2)} Q ${ctrl2x.toFixed(2)} ${ctrl2y.toFixed(2)} ${cx.toFixed(2)} ${cy.toFixed(2)}`,
    type: 'glyph',
    strokeWidth: 1,
    delay,
    duration: 300,
  };
}

/**
 * Assign animation timing to paths and nodes
 */
function assignAnimationTiming(paths: SigilPath[], nodes: SigilNode[]): void {
  // Sort by existing delay, then assign sequential timing
  paths.sort((a, b) => (a.delay ?? 0) - (b.delay ?? 0));

  let currentDelay = 0;
  for (const path of paths) {
    if (path.delay === undefined || path.delay < currentDelay) {
      path.delay = currentDelay;
    }
    currentDelay = (path.delay ?? 0) + ((path.duration ?? 300) * 0.4);
  }

  // Nodes appear during path animation
  const nodeStartDelay = Math.max(200, currentDelay / 2);
  nodes.forEach((node, i) => {
    (node as any).delay = nodeStartDelay + i * 50;
    (node as any).duration = 250;
  });
}
