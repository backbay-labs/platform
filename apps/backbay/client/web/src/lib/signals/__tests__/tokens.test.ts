/**
 * Signal Token Tests
 *
 * Tests for signal-to-UI token mapping.
 * See: docs/specs/backbay/lens-console-primitives.md (Section 4.6)
 */

import { describe, it, expect } from 'vitest';
import {
  urgencyToHue,
  urgencyToColor,
  confidenceToOpacity,
  driftToDashArray,
  focusToGlow,
  urgencyToPulsePeriod,
  computeNodeTokens,
  computeEdgeTokens,
  signalsToCSSVars,
  URGENCY_HUE_RANGE,
  CONFIDENCE_OPACITY_RANGE,
  PULSE_PERIOD_RANGE,
  STATUS_COLORS,
} from '../tokens';
import { createSignalMap } from '../compute';

describe('urgencyToHue', () => {
  it('returns low hue (50) for urgency 0', () => {
    expect(urgencyToHue(0)).toBe(URGENCY_HUE_RANGE.low);
  });

  it('returns high hue (5) for urgency 1', () => {
    expect(urgencyToHue(1)).toBe(URGENCY_HUE_RANGE.high);
  });

  it('interpolates linearly', () => {
    const mid = (URGENCY_HUE_RANGE.low + URGENCY_HUE_RANGE.high) / 2;
    expect(urgencyToHue(0.5)).toBeCloseTo(mid);
  });

  it('clamps out-of-range values', () => {
    expect(urgencyToHue(-1)).toBe(URGENCY_HUE_RANGE.low);
    expect(urgencyToHue(2)).toBe(URGENCY_HUE_RANGE.high);
  });
});

describe('urgencyToColor', () => {
  it('returns HSL color string', () => {
    const color = urgencyToColor(0.5);
    expect(color).toMatch(/^hsl\(\d+\.?\d*, \d+%, \d+%\)$/);
  });

  it('uses custom saturation and lightness', () => {
    const color = urgencyToColor(0.5, 50, 40);
    expect(color).toContain('50%');
    expect(color).toContain('40%');
  });
});

describe('confidenceToOpacity', () => {
  it('returns low opacity (0.45) for confidence 0', () => {
    expect(confidenceToOpacity(0)).toBe(CONFIDENCE_OPACITY_RANGE.low);
  });

  it('returns high opacity (1.0) for confidence 1', () => {
    expect(confidenceToOpacity(1)).toBe(CONFIDENCE_OPACITY_RANGE.high);
  });

  it('interpolates linearly', () => {
    const mid = (CONFIDENCE_OPACITY_RANGE.low + CONFIDENCE_OPACITY_RANGE.high) / 2;
    expect(confidenceToOpacity(0.5)).toBeCloseTo(mid);
  });
});

describe('driftToDashArray', () => {
  it('returns "none" for low drift', () => {
    expect(driftToDashArray(0)).toBe('none');
    expect(driftToDashArray(0.05)).toBe('none');
  });

  it('returns dash pattern for drift >= 0.1', () => {
    const pattern = driftToDashArray(0.5);
    expect(pattern).not.toBe('none');
    expect(pattern).toMatch(/^\d+\.?\d* \d+\.?\d*$/);
  });

  it('increases gap with higher drift', () => {
    const lowDrift = driftToDashArray(0.2);
    const highDrift = driftToDashArray(0.8);

    // Parse gap values (second number in pattern)
    const lowGap = parseFloat(lowDrift.split(' ')[1]);
    const highGap = parseFloat(highDrift.split(' ')[1]);

    expect(highGap).toBeGreaterThan(lowGap);
  });
});

describe('focusToGlow', () => {
  it('returns zero glow for focus 0', () => {
    const glow = focusToGlow(0);
    expect(glow.radius).toBe(0);
    expect(glow.opacity).toBe(0);
  });

  it('returns max glow for focus 1', () => {
    const glow = focusToGlow(1);
    expect(glow.radius).toBeCloseTo(0.45);
    expect(glow.opacity).toBeCloseTo(0.6);
  });

  it('scales linearly', () => {
    const glow = focusToGlow(0.5);
    expect(glow.radius).toBeCloseTo(0.225);
    expect(glow.opacity).toBeCloseTo(0.3);
  });
});

describe('urgencyToPulsePeriod', () => {
  it('returns slow period (3.0s) for urgency 0', () => {
    expect(urgencyToPulsePeriod(0)).toBe(PULSE_PERIOD_RANGE.low);
  });

  it('returns fast period (1.2s) for urgency 1', () => {
    expect(urgencyToPulsePeriod(1)).toBe(PULSE_PERIOD_RANGE.high);
  });

  it('interpolates linearly', () => {
    const mid = (PULSE_PERIOD_RANGE.low + PULSE_PERIOD_RANGE.high) / 2;
    expect(urgencyToPulsePeriod(0.5)).toBeCloseTo(mid);
  });
});

describe('computeNodeTokens', () => {
  it('returns all required style properties', () => {
    const signals = createSignalMap({ urgency: 0.5, confidence: 0.8 });
    const tokens = computeNodeTokens(signals);

    expect(tokens).toHaveProperty('color');
    expect(tokens).toHaveProperty('opacity');
    expect(tokens).toHaveProperty('boxShadow');
    expect(tokens).toHaveProperty('animation');
  });

  it('overrides color for failed status', () => {
    const signals = createSignalMap({});
    const tokens = computeNodeTokens(signals, 'failed');

    expect(tokens.borderColor).toBe(STATUS_COLORS.failed);
    expect(tokens.color).toBe(STATUS_COLORS.failed);
  });

  it('sets running animation for running status', () => {
    const signals = createSignalMap({});
    const tokens = computeNodeTokens(signals, 'running');

    expect(tokens.animation).toContain('pulse');
    expect(tokens.borderColor).toBe(STATUS_COLORS.running);
  });

  it('sets border color for stale status', () => {
    const signals = createSignalMap({});
    const tokens = computeNodeTokens(signals, 'stale');

    expect(tokens.borderColor).toBe(STATUS_COLORS.stale);
  });
});

describe('computeEdgeTokens', () => {
  it('returns solid stroke for high confidence', () => {
    const tokens = computeEdgeTokens({ confidence: 1, drift: 0 });

    expect(tokens.stroke).toBe('#4a6fa5'); // Steel
    expect(tokens.strokeDasharray).toBe('none');
  });

  it('returns muted stroke for low confidence', () => {
    const tokens = computeEdgeTokens({ confidence: 0.3, drift: 0 });

    expect(tokens.stroke).toBe('#555555'); // Muted
  });

  it('returns dashed stroke for high drift', () => {
    const tokens = computeEdgeTokens({ confidence: 1, drift: 0.5 });

    expect(tokens.strokeDasharray).not.toBe('none');
  });
});

describe('signalsToCSSVars', () => {
  it('returns all signal CSS variables', () => {
    const signals = createSignalMap({
      urgency: 0.7,
      confidence: 0.5,
      drift: 0.3,
      effort: 0.4,
      focus: 0.2,
      cost: 0.1,
    });

    const vars = signalsToCSSVars(signals);

    expect(vars['--signal-urgency']).toBe('0.700');
    expect(vars['--signal-confidence']).toBe('0.500');
    expect(vars['--signal-drift']).toBe('0.300');
    expect(vars['--signal-effort']).toBe('0.400');
    expect(vars['--signal-focus']).toBe('0.200');
    expect(vars['--signal-cost']).toBe('0.100');
    expect(vars['--signal-risk']).toBeDefined();
  });

  it('includes derived UI tokens', () => {
    const signals = createSignalMap({ urgency: 0.5 });
    const vars = signalsToCSSVars(signals);

    expect(vars['--urgency-hue']).toBeDefined();
    expect(vars['--confidence-opacity']).toBeDefined();
    expect(vars['--focus-glow-radius']).toBeDefined();
    expect(vars['--pulse-period']).toBeDefined();
  });
});

describe('STATUS_COLORS', () => {
  it('has all required status colors', () => {
    expect(STATUS_COLORS.ok).toBe('#7aa2f7');
    expect(STATUS_COLORS.running).toBe('#f2c96b');
    expect(STATUS_COLORS.failed).toBe('#dc143c');
    expect(STATUS_COLORS.stale).toBe('#9aa4b4');
  });
});
