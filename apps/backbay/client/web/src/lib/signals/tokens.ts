/**
 * Signal-to-UI Token Mapping
 *
 * Concrete CSS values for signal-driven visuals.
 * See: docs/specs/backbay/lens-console-primitives.md (Section 4.6)
 */

import type { SignalValue, NodeStatus, SignalMap } from '../../types/primitives';
import { clamp } from './compute';

// -----------------------------------------------------------------------------
// Token Constants (from spec)
// -----------------------------------------------------------------------------

/** Urgency maps to hue: 50 (low/yellow) -> 5 (high/red) */
export const URGENCY_HUE_RANGE = { low: 50, high: 5 } as const;

/** Confidence maps to opacity: 0.45 (low) -> 1.0 (high) */
export const CONFIDENCE_OPACITY_RANGE = { low: 0.45, high: 1.0 } as const;

/** Drift dash pattern: length 0.22, gap 0.16 */
export const DRIFT_DASH = { length: 0.22, gap: 0.16 } as const;

/** Focus glow: radius 0.45, opacity 0.6 */
export const FOCUS_GLOW = { radius: 0.45, opacity: 0.6 } as const;

/** Pulse period: 3.0s (low urgency) -> 1.2s (high urgency) */
export const PULSE_PERIOD_RANGE = { low: 3.0, high: 1.2 } as const;

/** Status colors (from spec) */
export const STATUS_COLORS: Record<NodeStatus, string> = {
  ok: '#7aa2f7',
  running: '#f2c96b',
  failed: '#dc143c',
  stale: '#9aa4b4',
} as const;

// -----------------------------------------------------------------------------
// Signal-to-Token Functions
// -----------------------------------------------------------------------------

/**
 * Get hue for urgency signal.
 * High urgency = warm red (hue 5), low urgency = yellow (hue 50).
 */
export function urgencyToHue(urgency: SignalValue): number {
  const t = clamp(urgency);
  return URGENCY_HUE_RANGE.low + t * (URGENCY_HUE_RANGE.high - URGENCY_HUE_RANGE.low);
}

/**
 * Get CSS color for urgency signal.
 * Returns HSL color string.
 */
export function urgencyToColor(urgency: SignalValue, saturation = 75, lightness = 55): string {
  const hue = urgencyToHue(urgency);
  return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
}

/**
 * Get opacity for confidence signal.
 * High confidence = solid (1.0), low confidence = faded (0.45).
 */
export function confidenceToOpacity(confidence: SignalValue): number {
  const t = clamp(confidence);
  return CONFIDENCE_OPACITY_RANGE.low + t * (CONFIDENCE_OPACITY_RANGE.high - CONFIDENCE_OPACITY_RANGE.low);
}

/**
 * Get dash array for drift signal.
 * Returns SVG dash array string, or 'none' for low drift.
 */
export function driftToDashArray(drift: SignalValue): string {
  if (drift < 0.1) return 'none';
  // Scale dash length inversely with drift (more drift = shorter dashes)
  const scale = 1 - clamp(drift) * 0.5;
  const length = DRIFT_DASH.length * scale;
  const gap = DRIFT_DASH.gap * (1 + clamp(drift) * 0.5);
  return `${length} ${gap}`;
}

/**
 * Get glow parameters for focus signal.
 * Returns { radius, opacity } for CSS box-shadow or Three.js glow.
 */
export function focusToGlow(focus: SignalValue): { radius: number; opacity: number } {
  const t = clamp(focus);
  return {
    radius: FOCUS_GLOW.radius * t,
    opacity: FOCUS_GLOW.opacity * t,
  };
}

/**
 * Get CSS box-shadow for focus glow.
 */
export function focusToBoxShadow(focus: SignalValue, color = '#d4a84b'): string {
  const { radius, opacity } = focusToGlow(focus);
  if (opacity < 0.05) return 'none';
  const blurPx = radius * 40; // Scale to reasonable pixel values
  return `0 0 ${blurPx}px rgba(${hexToRgb(color)}, ${opacity})`;
}

/**
 * Get pulse animation duration for urgency signal.
 * High urgency = fast pulse (1.2s), low urgency = slow pulse (3.0s).
 */
export function urgencyToPulsePeriod(urgency: SignalValue): number {
  const t = clamp(urgency);
  return PULSE_PERIOD_RANGE.low + t * (PULSE_PERIOD_RANGE.high - PULSE_PERIOD_RANGE.low);
}

/**
 * Get CSS animation string for urgency pulse.
 */
export function urgencyToPulseAnimation(urgency: SignalValue): string {
  if (urgency < 0.1) return 'none';
  const period = urgencyToPulsePeriod(urgency);
  return `pulse ${period}s ease-in-out infinite`;
}

// -----------------------------------------------------------------------------
// Composite Token Styles
// -----------------------------------------------------------------------------

export interface NodeTokenStyles {
  /** Background/fill color based on urgency */
  color: string;
  /** Opacity based on confidence */
  opacity: number;
  /** Glow effect based on focus */
  boxShadow: string;
  /** Pulse animation based on urgency */
  animation: string;
  /** Border color for status override */
  borderColor?: string;
}

/**
 * Compute all visual tokens for a node.
 * Status overrides signal-driven styles when applicable.
 */
export function computeNodeTokens(
  signals: SignalMap,
  status?: NodeStatus
): NodeTokenStyles {
  const baseStyles: NodeTokenStyles = {
    color: urgencyToColor(signals.urgency),
    opacity: confidenceToOpacity(signals.confidence),
    boxShadow: focusToBoxShadow(signals.focus),
    animation: urgencyToPulseAnimation(signals.urgency),
  };

  // Status overrides for failure/active states
  if (status && status !== 'ok') {
    baseStyles.borderColor = STATUS_COLORS[status];
    if (status === 'failed') {
      baseStyles.color = STATUS_COLORS.failed;
    } else if (status === 'running') {
      baseStyles.animation = 'pulse 1.5s ease-in-out infinite';
    }
  }

  return baseStyles;
}

export interface EdgeTokenStyles {
  /** Stroke color based on confidence */
  stroke: string;
  /** Stroke opacity based on confidence */
  strokeOpacity: number;
  /** Dash array based on drift */
  strokeDasharray: string;
}

/**
 * Compute visual tokens for an edge.
 */
export function computeEdgeTokens(signals: Partial<SignalMap>): EdgeTokenStyles {
  const confidence = signals.confidence ?? 1;
  const drift = signals.drift ?? 0;

  return {
    stroke: confidence > 0.5 ? '#4a6fa5' : '#555555', // steel vs muted
    strokeOpacity: confidenceToOpacity(confidence),
    strokeDasharray: driftToDashArray(drift),
  };
}

// -----------------------------------------------------------------------------
// CSS Custom Properties
// -----------------------------------------------------------------------------

/**
 * Generate CSS custom properties for signals.
 * Use in inline styles or CSS-in-JS.
 */
export function signalsToCSSVars(signals: SignalMap): Record<string, string> {
  return {
    '--signal-urgency': signals.urgency.toFixed(3),
    '--signal-confidence': signals.confidence.toFixed(3),
    '--signal-drift': signals.drift.toFixed(3),
    '--signal-effort': signals.effort.toFixed(3),
    '--signal-focus': signals.focus.toFixed(3),
    '--signal-cost': signals.cost.toFixed(3),
    '--signal-risk': signals.risk.toFixed(3),
    '--urgency-hue': `${urgencyToHue(signals.urgency)}`,
    '--confidence-opacity': confidenceToOpacity(signals.confidence).toFixed(3),
    '--focus-glow-radius': `${focusToGlow(signals.focus).radius}`,
    '--pulse-period': `${urgencyToPulsePeriod(signals.urgency)}s`,
  };
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/** Convert hex color to RGB values string */
function hexToRgb(hex: string): string {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return '255, 255, 255';
  return `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}`;
}
