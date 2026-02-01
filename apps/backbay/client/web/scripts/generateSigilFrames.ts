#!/usr/bin/env bun
/**
 * Sigil Frame Pack Generator
 *
 * Generates 7 modes × 8 frames = 56 SVGs for cod3x sigil animation.
 *
 * Run: bun apps/backbay/client/web/scripts/generateSigilFrames.ts
 */

import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

type SigilMode = 'idle' | 'routing' | 'dispatch' | 'speculate' | 'voting' | 'gating' | 'error';

interface FrameParams {
  frameIndex: number;      // 0-7
  mode: SigilMode;
  // Animation parameters
  dashOffset1: number;     // outer dashed ring
  dashOffset2: number;     // inner dashed ring
  scanArcAngle: number;    // 0-360 degrees
  gateOpacities: [number, number, number];  // top, mid, bottom
  triangleOpacity: number;
  crossOpacity: number;
  sparkPositions: Array<{ cx: number; cy: number; opacity: number }>;
  // Mode-specific
  jitter?: { x: number; y: number };
  extraArcs?: number;      // for speculate mode
  ringExpand?: number;     // for dispatch mode
  convergeFactor?: number; // for voting mode
}

// ─────────────────────────────────────────────────────────────────────────────
// Seeded PRNG (mulberry32)
// ─────────────────────────────────────────────────────────────────────────────

function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Mode-specific parameter generators
// ─────────────────────────────────────────────────────────────────────────────

const BASE_SPARKS = [
  { cx: 192, cy: 194 },
  { cx: 325, cy: 188 },
  { cx: 318, cy: 322 },
  { cx: 186, cy: 328 },
];

function generateIdleParams(frameIndex: number): FrameParams {
  const rng = mulberry32(1000 + frameIndex);
  const t = frameIndex / 8;

  return {
    frameIndex,
    mode: 'idle',
    dashOffset1: frameIndex * 10,
    dashOffset2: frameIndex * 6,
    scanArcAngle: frameIndex * 45,
    gateOpacities: [0.75, 0.55, 0.40],
    triangleOpacity: 0.82,
    crossOpacity: 0.50,
    sparkPositions: BASE_SPARKS.map((s, i) => ({
      cx: s.cx + Math.sin(t * Math.PI * 2 + i) * 4,
      cy: s.cy + Math.cos(t * Math.PI * 2 + i) * 4,
      opacity: 0.7 + rng() * 0.15,
    })),
  };
}

function generateRoutingParams(frameIndex: number): FrameParams {
  const rng = mulberry32(2000 + frameIndex);
  const t = frameIndex / 8;

  // Dashes flow outward - increasing offset
  return {
    frameIndex,
    mode: 'routing',
    dashOffset1: frameIndex * 15,  // faster flow
    dashOffset2: frameIndex * 10,
    scanArcAngle: frameIndex * 45,  // continuous sweep
    gateOpacities: [0.75, 0.55, 0.40],
    triangleOpacity: 0.82,
    crossOpacity: 0.50 + Math.sin(t * Math.PI * 2) * 0.15,  // pulse
    sparkPositions: BASE_SPARKS.map((s, i) => {
      // Sparks pulse sequentially
      const phase = (t + i * 0.25) % 1;
      return {
        cx: s.cx,
        cy: s.cy,
        opacity: 0.4 + Math.sin(phase * Math.PI * 2) * 0.5,
      };
    }),
  };
}

function generateDispatchParams(frameIndex: number): FrameParams {
  const rng = mulberry32(3000 + frameIndex);
  const t = frameIndex / 8;

  // Burst from center - rings "expand"
  return {
    frameIndex,
    mode: 'dispatch',
    dashOffset1: -frameIndex * 20,  // reverse flow (outward burst)
    dashOffset2: -frameIndex * 12,
    scanArcAngle: frameIndex * 45,
    gateOpacities: [0.75, 0.55, 0.40],
    triangleOpacity: 0.9 - t * 0.3,  // bright then fade
    crossOpacity: 0.7 - t * 0.3,
    ringExpand: t * 8,  // subtle expansion
    sparkPositions: BASE_SPARKS.map((s, i) => {
      // Sparks scatter outward
      const angle = Math.atan2(s.cy - 256, s.cx - 256);
      const dist = t * 20;
      return {
        cx: s.cx + Math.cos(angle) * dist,
        cy: s.cy + Math.sin(angle) * dist,
        opacity: 0.9 - t * 0.4,
      };
    }),
  };
}

function generateSpeculateParams(frameIndex: number): FrameParams {
  const rng = mulberry32(4000 + frameIndex);
  const t = frameIndex / 8;

  // Triple-phase pulse - 3 overlapping cycles
  const phase1 = Math.sin(t * Math.PI * 2) * 0.5 + 0.5;
  const phase2 = Math.sin(t * Math.PI * 2 + (Math.PI * 2) / 3) * 0.5 + 0.5;
  const phase3 = Math.sin(t * Math.PI * 2 + (Math.PI * 4) / 3) * 0.5 + 0.5;

  return {
    frameIndex,
    mode: 'speculate',
    dashOffset1: frameIndex * 12,
    dashOffset2: frameIndex * 8,
    scanArcAngle: frameIndex * 45,
    gateOpacities: [0.5 + phase1 * 0.4, 0.5 + phase2 * 0.4, 0.5 + phase3 * 0.4],
    triangleOpacity: 0.7 + Math.sin(t * Math.PI * 6) * 0.2,  // faster pulse
    crossOpacity: 0.50,
    extraArcs: 3,  // multiple scan arcs
    sparkPositions: [
      // Group 1 pulses
      { cx: 192, cy: 194, opacity: 0.3 + phase1 * 0.6 },
      { cx: 325, cy: 188, opacity: 0.3 + phase1 * 0.6 },
      // Group 2 pulses
      { cx: 318, cy: 322, opacity: 0.3 + phase2 * 0.6 },
      { cx: 186, cy: 328, opacity: 0.3 + phase2 * 0.6 },
      // Group 3 (extra sparks)
      { cx: 256, cy: 160, opacity: 0.3 + phase3 * 0.6 },
      { cx: 340, cy: 280, opacity: 0.3 + phase3 * 0.6 },
    ],
  };
}

function generateVotingParams(frameIndex: number): FrameParams {
  const rng = mulberry32(5000 + frameIndex);
  const t = frameIndex / 8;

  // Converge inward
  return {
    frameIndex,
    mode: 'voting',
    dashOffset1: -frameIndex * 15,  // inward flow
    dashOffset2: -frameIndex * 10,
    scanArcAngle: 180 - frameIndex * 22.5,  // converging arcs
    gateOpacities: [
      0.6 + t * 0.3,  // gates brighten as voting progresses
      0.5 + t * 0.35,
      0.4 + t * 0.4,
    ],
    triangleOpacity: 0.7 + t * 0.25,  // triangle strengthens
    crossOpacity: 0.4 + t * 0.3,
    convergeFactor: t,
    sparkPositions: BASE_SPARKS.map((s, i) => {
      // Sparks converge toward center
      const toCenter = { x: 256 - s.cx, y: 256 - s.cy };
      return {
        cx: s.cx + toCenter.x * t * 0.3,
        cy: s.cy + toCenter.y * t * 0.3,
        opacity: 0.6 + t * 0.3,
      };
    }),
  };
}

function generateGatingParams(frameIndex: number): FrameParams {
  const rng = mulberry32(6000 + frameIndex);

  // Gate bar emphasis sequence: top → mid → bottom
  const gatePhase = (frameIndex % 3);
  const gatePulse = Math.sin((frameIndex / 8) * Math.PI * 2) * 0.2;

  const gateOpacities: [number, number, number] = [0.5, 0.5, 0.5];
  gateOpacities[gatePhase] = 0.95;
  // Secondary emphasis
  gateOpacities[(gatePhase + 1) % 3] = 0.7;

  return {
    frameIndex,
    mode: 'gating',
    dashOffset1: 0,  // static
    dashOffset2: 0,
    scanArcAngle: [0, 90, 180, 270, 0, 90, 180, 270][frameIndex],  // pauses at cardinals
    gateOpacities,
    triangleOpacity: 0.82,
    crossOpacity: 0.50,
    sparkPositions: BASE_SPARKS.map((s, i) => ({
      cx: s.cx,
      cy: s.cy,
      opacity: i === gatePhase ? 0.95 : 0.5,  // spark matches gate emphasis
    })),
  };
}

function generateErrorParams(frameIndex: number): FrameParams {
  const rng = mulberry32(7000 + frameIndex);

  // Asymmetric jitter
  const jitterPatterns = [
    { x: -3, y: 2 },
    { x: 4, y: -1 },
    { x: -2, y: -3 },
    { x: 1, y: 4 },
    { x: -4, y: 0 },
    { x: 3, y: -2 },
    { x: 0, y: 3 },
    { x: -1, y: -4 },
  ];

  // Broken dash pattern (gaps)
  const dashOffset = frameIndex * 25 + (rng() > 0.5 ? 50 : 0);

  return {
    frameIndex,
    mode: 'error',
    dashOffset1: dashOffset,
    dashOffset2: dashOffset * 0.7,
    scanArcAngle: frameIndex * 45 + (rng() - 0.5) * 30,  // erratic
    gateOpacities: [
      0.3 + rng() * 0.6,
      0.3 + rng() * 0.6,
      0.3 + rng() * 0.6,
    ],
    triangleOpacity: 0.5 + rng() * 0.4,
    crossOpacity: 0.3 + rng() * 0.4,
    jitter: jitterPatterns[frameIndex],
    sparkPositions: BASE_SPARKS.map((s) => ({
      cx: s.cx + (rng() - 0.5) * 10,
      cy: s.cy + (rng() - 0.5) * 10,
      opacity: rng() * 0.9,
    })),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SVG Generator
// ─────────────────────────────────────────────────────────────────────────────

function generateScanArc(angle: number, extraArcs?: number): string {
  const arcs: string[] = [];
  const cx = 256, cy = 256, r = 140;
  const arcLength = 60; // degrees

  const addArc = (startAngle: number, opacity: number) => {
    const startRad = (startAngle * Math.PI) / 180;
    const endRad = ((startAngle + arcLength) * Math.PI) / 180;
    const x1 = cx + r * Math.cos(startRad);
    const y1 = cy + r * Math.sin(startRad);
    const x2 = cx + r * Math.cos(endRad);
    const y2 = cy + r * Math.sin(endRad);
    arcs.push(`<path d="M${x1.toFixed(0)} ${y1.toFixed(0)} A${r} ${r} 0 0 1 ${x2.toFixed(0)} ${y2.toFixed(0)}" opacity="${opacity.toFixed(2)}"></path>`);
  };

  addArc(angle - 90, 0.30);

  if (extraArcs && extraArcs >= 2) {
    addArc(angle - 90 + 120, 0.25);
  }
  if (extraArcs && extraArcs >= 3) {
    addArc(angle - 90 + 240, 0.20);
  }

  return arcs.join('\n    ');
}

function generateFrame(params: FrameParams): string {
  const {
    frameIndex,
    mode,
    dashOffset1,
    dashOffset2,
    scanArcAngle,
    gateOpacities,
    triangleOpacity,
    crossOpacity,
    sparkPositions,
    jitter,
    extraArcs,
    ringExpand = 0,
  } = params;

  const jx = jitter?.x ?? 0;
  const jy = jitter?.y ?? 0;

  // Error mode uses broken dash pattern
  const dashArray1 = mode === 'error' ? '22 18 8 26' : '22 18';
  const dashArray2 = mode === 'error' ? '10 14 6 18' : '10 14';

  const sparks = sparkPositions
    .map((s) => `<circle cx="${s.cx.toFixed(0)}" cy="${s.cy.toFixed(0)}" r="5" opacity="${s.opacity.toFixed(2)}"></circle>`)
    .join('\n    ');

  const scanArc = generateScanArc(scanArcAngle, extraArcs);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none" aria-label="cod3x sigil ${mode} frame ${frameIndex}">
  <g stroke="currentColor" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"${jitter ? ` transform="translate(${jx}, ${jy})"` : ''}>
    <!-- outer rings -->
    <circle cx="256" cy="256" r="${220 + ringExpand}"></circle>
    <circle cx="256" cy="256" r="${172 + ringExpand * 0.7}" opacity="0.55" stroke-dasharray="${dashArray1}" stroke-dashoffset="${dashOffset1}"></circle>
    <circle cx="256" cy="256" r="${124 + ringExpand * 0.4}" opacity="0.30" stroke-dasharray="${dashArray2}" stroke-dashoffset="${dashOffset2}"></circle>

    <!-- hexagons -->
    <path d="M256 92 L370 158 L370 354 L256 420 L142 354 L142 158 Z" opacity="0.85"></path>
    <path d="M256 130 L336 176 L336 336 L256 382 L176 336 L176 176 Z" opacity="0.45"></path>

    <!-- cross lines -->
    <path d="M256 104 V408" opacity="${crossOpacity.toFixed(2)}"></path>
    <path d="M104 256 H408" opacity="${crossOpacity.toFixed(2)}"></path>

    <!-- weave arcs -->
    <path d="M256 156 C300 172, 340 212, 356 256 C340 300, 300 340, 256 356" opacity="0.70"></path>
    <path d="M256 156 C212 172, 172 212, 156 256 C172 300, 212 340, 256 356" opacity="0.35"></path>

    <!-- cardinal nodes -->
    <circle cx="256" cy="142" r="10"></circle>
    <circle cx="356" cy="256" r="10"></circle>
    <circle cx="156" cy="256" r="10"></circle>

    <!-- vote triangle -->
    <path d="M256 178 L318 286 L194 286 Z" opacity="${triangleOpacity.toFixed(2)}"></path>
    <circle cx="256" cy="250" r="8"></circle>

    <!-- gates -->
    <path d="M210 330 H302" opacity="${gateOpacities[0].toFixed(2)}"></path>
    <path d="M224 356 H288" opacity="${gateOpacities[1].toFixed(2)}"></path>
    <path d="M238 382 H274" opacity="${gateOpacities[2].toFixed(2)}"></path>

    <!-- central C + 3 + X mark -->
    <path d="M286 224 C268 206, 244 206, 226 224 C208 242, 208 270, 226 288 C244 306, 268 306, 286 288"></path>
    <path d="M304 232 C322 232, 334 244, 334 256 C334 268, 322 280, 304 280" opacity="0.85"></path>
    <path d="M304 200 C330 200, 352 218, 352 240" opacity="0.40"></path>
    <path d="M304 312 C330 312, 352 294, 352 272" opacity="0.40"></path>
    <path d="M372 196 L420 244" opacity="0.55"></path>
    <path d="M420 196 L372 244" opacity="0.55"></path>

    <!-- scan arc -->
    ${scanArc}

    <!-- cardinal ticks -->
    <path d="M256 56 V86"></path>
    <path d="M456 256 H426"></path>
    <path d="M256 456 V426"></path>
    <path d="M56 256 H86"></path>

    <!-- sparks -->
    ${sparks}
  </g>
</svg>
`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Main
// ─────────────────────────────────────────────────────────────────────────────

const MODES: SigilMode[] = ['idle', 'routing', 'dispatch', 'speculate', 'voting', 'gating', 'error'];

const PARAM_GENERATORS: Record<SigilMode, (frameIndex: number) => FrameParams> = {
  idle: generateIdleParams,
  routing: generateRoutingParams,
  dispatch: generateDispatchParams,
  speculate: generateSpeculateParams,
  voting: generateVotingParams,
  gating: generateGatingParams,
  error: generateErrorParams,
};

function main() {
  const outputDir = join(import.meta.dir, '../public/sigils/cod3x');

  console.log('Generating sigil frame packs...');
  console.log(`Output: ${outputDir}\n`);

  let totalFiles = 0;

  for (const mode of MODES) {
    const modeDir = join(outputDir, mode);
    mkdirSync(modeDir, { recursive: true });

    console.log(`  ${mode}/`);

    for (let i = 0; i < 8; i++) {
      const params = PARAM_GENERATORS[mode](i);
      const svg = generateFrame(params);
      const filename = `${mode}-${i + 1}.svg`;
      const filepath = join(modeDir, filename);

      writeFileSync(filepath, svg);
      console.log(`    ${filename}`);
      totalFiles++;
    }
  }

  console.log(`\n✓ Generated ${totalFiles} SVG files`);
}

main();
