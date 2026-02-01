/**
 * useSignalNode Hook
 *
 * Provides signal-driven styling for 3D graph nodes.
 * See: docs/specs/backbay/lens-console-primitives.md
 */

import { useMemo } from 'react';
import * as THREE from 'three';
import type { SignalMap, NodeStatus, DisclosureLayer } from '@/types/primitives';
import { useLensStore } from '@/state/lensStore';
import {
  urgencyToHue,
  confidenceToOpacity,
  urgencyToPulsePeriod,
  focusToGlow,
  STATUS_COLORS,
} from '@/lib/signals';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface SignalNodeStyle {
  /** Base material color */
  color: THREE.Color;
  /** Emissive color for glow */
  emissiveColor: THREE.Color;
  /** Emissive intensity (0-1) */
  emissiveIntensity: number;
  /** Material opacity */
  opacity: number;
  /** Glow halo radius multiplier */
  glowRadius: number;
  /** Glow halo opacity */
  glowOpacity: number;
  /** Pulse animation period in seconds */
  pulsePeriod: number;
  /** Whether to show pulse animation */
  shouldPulse: boolean;
  /** Ring color for status indication */
  ringColor?: THREE.Color;
  /** Whether to show the status ring */
  showRing: boolean;
}

export interface UseSignalNodeOptions {
  nodeId: string;
  /** Override signals (uses store if not provided) */
  signals?: SignalMap;
  /** Node status (overrides signal-driven styles) */
  status?: NodeStatus;
  /** Whether node is currently selected */
  isSelected?: boolean;
  /** Whether node is currently hovered */
  isHovered?: boolean;
  /** Disclosure layer for this node */
  disclosureLayer?: DisclosureLayer;
  /** Base category color (falls back to urgency-based) */
  categoryColor?: string;
}

// -----------------------------------------------------------------------------
// Hook
// -----------------------------------------------------------------------------

/**
 * Compute signal-driven styling for a 3D graph node.
 *
 * Combines signal values with status overrides to produce
 * material properties and animation parameters.
 */
export function useSignalNode(options: UseSignalNodeOptions): SignalNodeStyle {
  const {
    nodeId,
    signals: overrideSignals,
    status,
    isSelected = false,
    isHovered = false,
    disclosureLayer = 'L0',
    categoryColor,
  } = options;

  const storeSignals = useLensStore((s) => s.getNodeSignals(nodeId));
  const signals = overrideSignals ?? storeSignals;

  return useMemo(() => {
    const { urgency, confidence, focus, risk } = signals;

    // Base color: use category color or derive from urgency
    let baseColor: THREE.Color;
    if (categoryColor) {
      baseColor = new THREE.Color(categoryColor);
    } else {
      // Urgency-based warm color
      const hue = urgencyToHue(urgency);
      baseColor = new THREE.Color().setHSL(hue / 360, 0.75, 0.55);
    }

    // Emissive color: blend toward gold when focused/selected
    let emissiveColor = baseColor.clone();
    if (isSelected || focus > 0.5) {
      emissiveColor.lerp(new THREE.Color('#d4a84b'), 0.4);
    }

    // Emissive intensity: based on selection, hover, focus
    let emissiveIntensity = 0.2;
    if (isSelected) {
      emissiveIntensity = 0.8;
    } else if (isHovered) {
      emissiveIntensity = 0.6;
    } else if (focus > 0.3) {
      emissiveIntensity = 0.3 + focus * 0.4;
    }

    // Opacity: based on confidence (lower confidence = more transparent)
    const opacity = confidenceToOpacity(confidence);

    // Glow: based on focus signal
    const { radius: glowRadius, opacity: glowOpacity } = focusToGlow(focus);

    // Pulse: based on urgency
    const pulsePeriod = urgencyToPulsePeriod(urgency);
    const shouldPulse = urgency > 0.2 || status === 'running';

    // Status ring
    let ringColor: THREE.Color | undefined;
    let showRing = false;

    if (status && status !== 'ok') {
      ringColor = new THREE.Color(STATUS_COLORS[status]);
      showRing = true;
    } else if (risk > 0.5) {
      // High risk: show crimson ring
      ringColor = new THREE.Color(STATUS_COLORS.failed);
      showRing = true;
    } else if (isSelected) {
      // Selection ring
      ringColor = baseColor.clone();
      showRing = true;
    }

    // Disclosure layer adjustments
    if (disclosureLayer === 'L0') {
      // At glance level, reduce visual complexity
      emissiveIntensity *= 0.7;
    }

    return {
      color: baseColor,
      emissiveColor,
      emissiveIntensity,
      opacity: status === 'failed' ? Math.max(opacity, 0.6) : opacity,
      glowRadius: isSelected ? Math.max(glowRadius, 0.3) : glowRadius,
      glowOpacity: isSelected ? Math.max(glowOpacity, 0.15) : glowOpacity,
      pulsePeriod,
      shouldPulse,
      ringColor,
      showRing,
    };
  }, [signals, status, isSelected, isHovered, disclosureLayer, categoryColor]);
}

// -----------------------------------------------------------------------------
// Material Factory
// -----------------------------------------------------------------------------

/**
 * Create a Three.js material from signal node style.
 */
export function createSignalMaterial(style: SignalNodeStyle): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: style.color,
    emissive: style.emissiveColor,
    emissiveIntensity: style.emissiveIntensity,
    roughness: 0.22,
    metalness: 0.55,
    transparent: true,
    opacity: style.opacity,
    transmission: 0.2,
    thickness: 0.5,
  });
}

/**
 * Create a glow halo material from signal node style.
 */
export function createGlowMaterial(style: SignalNodeStyle): THREE.MeshBasicMaterial | null {
  if (style.glowOpacity < 0.05) return null;

  return new THREE.MeshBasicMaterial({
    color: style.emissiveColor,
    transparent: true,
    opacity: style.glowOpacity,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}
