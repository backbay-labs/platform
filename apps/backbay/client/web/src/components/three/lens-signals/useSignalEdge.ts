/**
 * useSignalEdge Hook
 *
 * Provides signal-driven styling for 3D graph edges.
 * See: docs/specs/backbay/lens-console-primitives.md
 */

import { useMemo } from 'react';
import * as THREE from 'three';
import type { SignalMap } from '@/types/primitives';
import { confidenceToOpacity, DRIFT_DASH } from '@/lib/signals';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface SignalEdgeStyle {
  /** Line color */
  color: THREE.Color;
  /** Line opacity */
  opacity: number;
  /** Whether edge should be dashed (drift) */
  isDashed: boolean;
  /** Dash scale (for LineDashedMaterial) */
  dashScale: number;
  /** Dash size */
  dashSize: number;
  /** Gap size */
  gapSize: number;
  /** Line width multiplier */
  lineWidth: number;
}

export interface UseSignalEdgeOptions {
  /** Edge signals (confidence and drift primarily) */
  signals?: Partial<SignalMap>;
  /** Whether this edge is part of the active path */
  isPathActive?: boolean;
  /** Whether this edge should be dimmed */
  isDimmed?: boolean;
  /** Base color (defaults to steel) */
  baseColor?: string;
}

// -----------------------------------------------------------------------------
// Hook
// -----------------------------------------------------------------------------

/**
 * Compute signal-driven styling for a 3D graph edge.
 */
export function useSignalEdge(options: UseSignalEdgeOptions = {}): SignalEdgeStyle {
  const {
    signals = {},
    isPathActive = false,
    isDimmed = false,
    baseColor = '#4a6fa5', // Steel
  } = options;

  return useMemo(() => {
    const confidence = signals.confidence ?? 1;
    const drift = signals.drift ?? 0;

    // Base color: steel for normal, gold-tinted for active path
    let color = new THREE.Color(baseColor);
    if (isPathActive) {
      color.lerp(new THREE.Color('#d4a84b'), 0.4);
    }

    // Opacity: based on confidence, reduced if dimmed
    let opacity = confidenceToOpacity(confidence);
    if (isDimmed) {
      opacity *= 0.2;
    }
    if (isPathActive) {
      opacity = Math.max(opacity, 0.8);
    }

    // Dashing: based on drift
    const isDashed = drift > 0.1;
    const dashScale = 1;
    // More drift = shorter dashes, larger gaps
    const dashSize = DRIFT_DASH.length * (1 - drift * 0.5);
    const gapSize = DRIFT_DASH.gap * (1 + drift * 0.5);

    // Line width: thicker for high confidence, thinner for low
    let lineWidth = 0.5 + confidence * 0.5;
    if (isPathActive) {
      lineWidth *= 1.5;
    }
    if (isDimmed) {
      lineWidth *= 0.5;
    }

    return {
      color,
      opacity,
      isDashed,
      dashScale,
      dashSize,
      gapSize,
      lineWidth,
    };
  }, [signals, isPathActive, isDimmed, baseColor]);
}

// -----------------------------------------------------------------------------
// Material Factory
// -----------------------------------------------------------------------------

/**
 * Create a Three.js line material from signal edge style.
 */
export function createSignalLineMaterial(
  style: SignalEdgeStyle
): THREE.LineBasicMaterial | THREE.LineDashedMaterial {
  if (style.isDashed) {
    return new THREE.LineDashedMaterial({
      color: style.color,
      transparent: true,
      opacity: style.opacity,
      dashSize: style.dashSize,
      gapSize: style.gapSize,
      scale: style.dashScale,
    });
  }

  return new THREE.LineBasicMaterial({
    color: style.color,
    transparent: true,
    opacity: style.opacity,
  });
}

/**
 * Compute line geometry dash distances for dashed edges.
 * Call this on the geometry for LineDashedMaterial to work.
 */
export function computeDashDistances(
  geometry: THREE.BufferGeometry,
  style: SignalEdgeStyle
): void {
  if (style.isDashed && 'computeLineDistances' in geometry) {
    (geometry as THREE.BufferGeometry & { computeLineDistances: () => void }).computeLineDistances();
  }
}
