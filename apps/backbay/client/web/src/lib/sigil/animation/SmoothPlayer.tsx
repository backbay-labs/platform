/**
 * SmoothPlayer
 *
 * Single animated SVG renderer for sigil animations.
 * Uses CSS animations for smooth continuous motion instead of frame cycling.
 *
 * Animations:
 * - Dash flow (stroke-dashoffset)
 * - Scan arc rotation
 * - Glow pulse
 * - Spark twinkle
 * - Gate bar sequence (for gating mode)
 */

import React, { useMemo } from 'react';
import type { SigilMode, StyleProfile, SigilTelemetry } from './types';
import { ERROR_GLOW_COLOR } from './profiles';

interface SmoothPlayerProps {
  mode: SigilMode;
  profile: StyleProfile;
  size: number;
  color?: string;
  glowColor?: string;
  telemetry?: SigilTelemetry;
  className?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Animation Parameters by Mode
// ─────────────────────────────────────────────────────────────────────────────

interface ModeAnimParams {
  dashDirection: 1 | -1;      // 1 = outward, -1 = inward
  dashSpeed: number;          // multiplier
  scanSpeed: number;          // multiplier
  scanArcs: number;           // 1-3
  trianglePulse: boolean;
  gatePulse: boolean;
  sparkPattern: 'steady' | 'sequential' | 'grouped' | 'erratic';
  glowPulse: boolean;
  jitter: boolean;
}

const MODE_PARAMS: Record<SigilMode, ModeAnimParams> = {
  idle: {
    dashDirection: 1,
    dashSpeed: 0.5,
    scanSpeed: 0.5,
    scanArcs: 1,
    trianglePulse: false,
    gatePulse: false,
    sparkPattern: 'steady',
    glowPulse: true,
    jitter: false,
  },
  routing: {
    dashDirection: 1,
    dashSpeed: 1.5,
    scanSpeed: 1.0,
    scanArcs: 1,
    trianglePulse: false,
    gatePulse: false,
    sparkPattern: 'sequential',
    glowPulse: false,
    jitter: false,
  },
  dispatch: {
    dashDirection: -1,  // outward burst
    dashSpeed: 2.0,
    scanSpeed: 1.0,
    scanArcs: 1,
    trianglePulse: true,
    gatePulse: false,
    sparkPattern: 'sequential',
    glowPulse: true,
    jitter: false,
  },
  speculate: {
    dashDirection: 1,
    dashSpeed: 1.2,
    scanSpeed: 1.5,
    scanArcs: 3,  // triple arcs
    trianglePulse: true,
    gatePulse: false,
    sparkPattern: 'grouped',
    glowPulse: true,
    jitter: false,
  },
  voting: {
    dashDirection: -1,  // inward converge
    dashSpeed: 1.0,
    scanSpeed: 0.8,
    scanArcs: 2,
    trianglePulse: true,
    gatePulse: true,
    sparkPattern: 'sequential',
    glowPulse: true,
    jitter: false,
  },
  gating: {
    dashDirection: 1,
    dashSpeed: 0.3,
    scanSpeed: 0.2,
    scanArcs: 1,
    trianglePulse: false,
    gatePulse: true,
    sparkPattern: 'sequential',
    glowPulse: false,
    jitter: false,
  },
  error: {
    dashDirection: 1,
    dashSpeed: 2.5,
    scanSpeed: 2.0,
    scanArcs: 1,
    trianglePulse: false,
    gatePulse: false,
    sparkPattern: 'erratic',
    glowPulse: false,
    jitter: true,
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// CSS Animation Generator
// ─────────────────────────────────────────────────────────────────────────────

function generateAnimationStyles(
  mode: SigilMode,
  profile: StyleProfile,
  isError: boolean
): string {
  const params = MODE_PARAMS[mode];
  const baseDuration = profile.duration;

  // Calculate actual durations
  const dashDuration = baseDuration / params.dashSpeed;
  const scanDuration = (baseDuration * 2) / (params.scanSpeed * profile.scanSpeed);
  const glowDuration = baseDuration * 1.5;
  const sparkDuration = baseDuration / 2;
  const gateDuration = baseDuration;

  const easing = profile.easing;
  const direction = params.dashDirection === 1 ? 'normal' : 'reverse';

  let css = `
    /* Reduced motion: disable all animations */
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.01ms !important;
      }
    }

    /* Base animations */
    @keyframes dashFlow {
      from { stroke-dashoffset: 0; }
      to { stroke-dashoffset: ${params.dashDirection * -100}; }
    }

    @keyframes scanRotate {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }

    @keyframes glowPulse {
      0%, 100% { opacity: ${profile.glowIntensity * 0.6}; }
      50% { opacity: ${profile.glowIntensity}; }
    }

    @keyframes sparkTwinkle {
      0%, 100% { opacity: 0.4; }
      50% { opacity: 1; }
    }

    @keyframes sparkSequential {
      0%, 20% { opacity: 0.3; }
      25%, 45% { opacity: 1; }
      50%, 100% { opacity: 0.3; }
    }

    @keyframes gatePulse {
      0%, 100% { opacity: 0.4; }
      33% { opacity: 1; }
      66% { opacity: 0.6; }
    }

    @keyframes trianglePulse {
      0%, 100% { opacity: 0.7; }
      50% { opacity: 0.95; }
    }

    /* Applied styles */
    .ring-dash-1 {
      animation: dashFlow ${dashDuration}ms ${easing} infinite;
    }

    .ring-dash-2 {
      animation: dashFlow ${dashDuration * 1.3}ms ${easing} infinite;
      animation-delay: -${dashDuration * 0.2}ms;
    }

    .scan-arc {
      transform-origin: 256px 256px;
      animation: scanRotate ${scanDuration}ms linear infinite;
    }

    .scan-arc-2 {
      transform-origin: 256px 256px;
      animation: scanRotate ${scanDuration}ms linear infinite;
      animation-delay: -${scanDuration / 3}ms;
    }

    .scan-arc-3 {
      transform-origin: 256px 256px;
      animation: scanRotate ${scanDuration}ms linear infinite;
      animation-delay: -${(scanDuration * 2) / 3}ms;
    }
  `;

  // Glow pulse
  if (params.glowPulse) {
    css += `
    .glow-layer {
      animation: glowPulse ${glowDuration}ms ${easing} infinite;
    }
    `;
  }

  // Triangle pulse
  if (params.trianglePulse) {
    css += `
    .vote-triangle {
      animation: trianglePulse ${baseDuration}ms ${easing} infinite;
    }
    `;
  }

  // Spark patterns
  if (params.sparkPattern === 'sequential') {
    css += `
    .spark-1 { animation: sparkSequential ${sparkDuration}ms ${easing} infinite; animation-delay: 0ms; }
    .spark-2 { animation: sparkSequential ${sparkDuration}ms ${easing} infinite; animation-delay: ${sparkDuration * 0.25}ms; }
    .spark-3 { animation: sparkSequential ${sparkDuration}ms ${easing} infinite; animation-delay: ${sparkDuration * 0.5}ms; }
    .spark-4 { animation: sparkSequential ${sparkDuration}ms ${easing} infinite; animation-delay: ${sparkDuration * 0.75}ms; }
    `;
  } else if (params.sparkPattern === 'grouped') {
    css += `
    .spark-1, .spark-2 { animation: sparkTwinkle ${sparkDuration}ms ${easing} infinite; }
    .spark-3, .spark-4 { animation: sparkTwinkle ${sparkDuration}ms ${easing} infinite; animation-delay: ${sparkDuration / 3}ms; }
    .spark-5, .spark-6 { animation: sparkTwinkle ${sparkDuration}ms ${easing} infinite; animation-delay: ${(sparkDuration * 2) / 3}ms; }
    `;
  } else if (params.sparkPattern === 'erratic') {
    css += `
    @keyframes sparkErratic {
      0%, 15%, 30%, 45%, 60%, 75%, 90%, 100% { opacity: 0.2; }
      10%, 25%, 55%, 85% { opacity: 1; }
    }
    .spark-1 { animation: sparkErratic ${sparkDuration * 0.7}ms steps(3) infinite; }
    .spark-2 { animation: sparkErratic ${sparkDuration * 0.5}ms steps(4) infinite; animation-delay: 50ms; }
    .spark-3 { animation: sparkErratic ${sparkDuration * 0.8}ms steps(3) infinite; animation-delay: 100ms; }
    .spark-4 { animation: sparkErratic ${sparkDuration * 0.6}ms steps(5) infinite; animation-delay: 75ms; }
    `;
  } else {
    // steady
    css += `
    .spark-1, .spark-2, .spark-3, .spark-4 {
      animation: sparkTwinkle ${sparkDuration * 2}ms ${easing} infinite;
    }
    `;
  }

  // Gate pulse (for gating/voting modes)
  if (params.gatePulse) {
    css += `
    @keyframes gate1Pulse {
      0%, 33%, 100% { opacity: 0.5; }
      11% { opacity: 1; }
    }
    @keyframes gate2Pulse {
      0%, 33%, 66%, 100% { opacity: 0.5; }
      44% { opacity: 1; }
    }
    @keyframes gate3Pulse {
      0%, 66%, 100% { opacity: 0.5; }
      77% { opacity: 1; }
    }
    .gate-1 { animation: gate1Pulse ${gateDuration}ms ${easing} infinite; }
    .gate-2 { animation: gate2Pulse ${gateDuration}ms ${easing} infinite; }
    .gate-3 { animation: gate3Pulse ${gateDuration}ms ${easing} infinite; }
    `;
  }

  // Jitter for error mode
  if (params.jitter) {
    css += `
    @keyframes jitter {
      0%, 100% { transform: translate(0, 0); }
      10% { transform: translate(-2px, 1px); }
      20% { transform: translate(3px, -1px); }
      30% { transform: translate(-1px, -2px); }
      40% { transform: translate(2px, 2px); }
      50% { transform: translate(-3px, 0); }
      60% { transform: translate(1px, -2px); }
      70% { transform: translate(-2px, 3px); }
      80% { transform: translate(3px, 1px); }
      90% { transform: translate(-1px, -1px); }
    }
    .jitter-layer {
      animation: jitter ${baseDuration * 0.3}ms steps(5) infinite;
    }
    `;
  }

  return css;
}

// ─────────────────────────────────────────────────────────────────────────────
// SVG Generator
// ─────────────────────────────────────────────────────────────────────────────

function generateSmoothSvg(
  mode: SigilMode,
  profile: StyleProfile,
  color: string,
  glowColor: string
): string {
  const params = MODE_PARAMS[mode];
  const isError = mode === 'error';

  // Dash arrays - error mode uses broken pattern
  const dashArray1 = isError ? '22 18 8 26' : '22 18';
  const dashArray2 = isError ? '10 14 6 18' : '10 14';

  // Generate scan arcs
  const scanArcs = [];
  for (let i = 0; i < params.scanArcs; i++) {
    const arcClass = i === 0 ? 'scan-arc' : `scan-arc-${i + 1}`;
    const opacity = 0.3 - i * 0.05;
    scanArcs.push(`
      <g class="${arcClass}">
        <path d="M256 116 A140 140 0 0 1 372 182" opacity="${opacity}" />
      </g>
    `);
  }

  // Extra sparks for speculate mode
  const extraSparks = params.sparkPattern === 'grouped' ? `
    <circle class="spark-5" cx="256" cy="160" r="5" opacity="0.7" />
    <circle class="spark-6" cx="340" cy="280" r="5" opacity="0.7" />
  ` : '';

  const jitterClass = params.jitter ? 'jitter-layer' : '';

  return `
    <g class="${jitterClass}" stroke="${color}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <!-- outer rings -->
      <circle cx="256" cy="256" r="220" />
      <circle class="ring-dash-1" cx="256" cy="256" r="172" opacity="0.55" stroke-dasharray="${dashArray1}" />
      <circle class="ring-dash-2" cx="256" cy="256" r="124" opacity="0.30" stroke-dasharray="${dashArray2}" />

      <!-- hexagons -->
      <path d="M256 92 L370 158 L370 354 L256 420 L142 354 L142 158 Z" opacity="0.85" />
      <path d="M256 130 L336 176 L336 336 L256 382 L176 336 L176 176 Z" opacity="0.45" />

      <!-- cross lines -->
      <path d="M256 104 V408" opacity="0.50" />
      <path d="M104 256 H408" opacity="0.50" />

      <!-- weave arcs -->
      <path d="M256 156 C300 172, 340 212, 356 256 C340 300, 300 340, 256 356" opacity="0.70" />
      <path d="M256 156 C212 172, 172 212, 156 256 C172 300, 212 340, 256 356" opacity="0.35" />

      <!-- cardinal nodes -->
      <circle cx="256" cy="142" r="10" />
      <circle cx="356" cy="256" r="10" />
      <circle cx="156" cy="256" r="10" />

      <!-- vote triangle -->
      <path class="vote-triangle" d="M256 178 L318 286 L194 286 Z" opacity="0.82" />
      <circle cx="256" cy="250" r="8" />

      <!-- gates -->
      <path class="gate-1" d="M210 330 H302" opacity="0.75" />
      <path class="gate-2" d="M224 356 H288" opacity="0.55" />
      <path class="gate-3" d="M238 382 H274" opacity="0.40" />

      <!-- central C + 3 + X mark -->
      <path d="M286 224 C268 206, 244 206, 226 224 C208 242, 208 270, 226 288 C244 306, 268 306, 286 288" />
      <path d="M304 232 C322 232, 334 244, 334 256 C334 268, 322 280, 304 280" opacity="0.85" />
      <path d="M304 200 C330 200, 352 218, 352 240" opacity="0.40" />
      <path d="M304 312 C330 312, 352 294, 352 272" opacity="0.40" />
      <path d="M372 196 L420 244" opacity="0.55" />
      <path d="M420 196 L372 244" opacity="0.55" />

      <!-- scan arcs -->
      ${scanArcs.join('')}

      <!-- cardinal ticks -->
      <path d="M256 56 V86" />
      <path d="M456 256 H426" />
      <path d="M256 456 V426" />
      <path d="M56 256 H86" />

      <!-- sparks -->
      <circle class="spark-1" cx="192" cy="194" r="5" opacity="0.80" />
      <circle class="spark-2" cx="325" cy="188" r="5" opacity="0.80" />
      <circle class="spark-3" cx="318" cy="322" r="5" opacity="0.80" />
      <circle class="spark-4" cx="186" cy="328" r="5" opacity="0.70" />
      ${extraSparks}
    </g>
  `;
}

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export function SmoothPlayer({
  mode,
  profile,
  size,
  color = 'currentColor',
  glowColor,
  telemetry,
  className,
}: SmoothPlayerProps) {
  const isError = mode === 'error';
  const effectiveGlowColor = isError ? ERROR_GLOW_COLOR : (glowColor || color);

  const animationStyles = useMemo(
    () => generateAnimationStyles(mode, profile, isError),
    [mode, profile, isError]
  );

  const svgContent = useMemo(
    () => generateSmoothSvg(mode, profile, color, effectiveGlowColor),
    [mode, profile, color, effectiveGlowColor]
  );

  // Glow filter
  const glowSize = Math.round(size * 0.15 * profile.glowIntensity);

  return (
    <div
      className={className}
      style={{
        width: size,
        height: size,
        filter: profile.glowIntensity > 0
          ? `drop-shadow(0 0 ${glowSize}px ${effectiveGlowColor})`
          : undefined,
        // Performance: contain paint to prevent layout thrashing
        contain: 'layout paint',
      }}
    >
      <svg
        viewBox="0 0 512 512"
        width={size}
        height={size}
        role="img"
        aria-label={`cod3x sigil: ${mode}`}
        // Accessibility: mark as decorative if no meaningful content
        aria-hidden={false}
        focusable={false}
      >
        <title>cod3x sigil - {mode} mode</title>
        <defs>
          <style>{animationStyles}</style>
        </defs>
        <g dangerouslySetInnerHTML={{ __html: svgContent }} />
      </svg>
    </div>
  );
}
