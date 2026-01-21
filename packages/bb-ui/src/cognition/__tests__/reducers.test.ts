import { describe, it, expect } from 'vitest';
import {
  reduceEvent,
  reduceDecay,
  MODE_TRANSITION_MAP,
} from '../reducers.js';
import { createInitialCognitionState } from '../types.js';
import type { CognitionEvent } from '../types.js';

describe('cognition/reducers', () => {
  describe('reduceEvent', () => {
    it('transitions to listening on ui.input_received', () => {
      const state = createInitialCognitionState({ mode: 'idle' });
      const event: CognitionEvent = { type: 'ui.input_received' };
      const next = reduceEvent(state, event);
      expect(next.mode).toBe('listening');
    });

    it('transitions to deliberating on run.started', () => {
      const state = createInitialCognitionState({ mode: 'idle' });
      const event: CognitionEvent = { type: 'run.started', runId: 'r1' };
      const next = reduceEvent(state, event);
      expect(next.mode).toBe('deliberating');
      expect(next.focusRunId).toBe('r1');
    });

    it('updates signals on signals.update', () => {
      const state = createInitialCognitionState();
      const event: CognitionEvent = {
        type: 'signals.update',
        signals: { workload: 0.8, risk: 0.5 },
      };
      const next = reduceEvent(state, event);
      expect(next.workload).toBe(0.8);
      expect(next.risk).toBe(0.5);
    });
  });

  describe('reduceDecay', () => {
    it('decays errorStress over time', () => {
      const state = createInitialCognitionState({ errorStress: 0.5 });
      const next = reduceDecay(state, 1000);
      expect(next.errorStress).toBeLessThan(0.5);
    });

    it('does not decay below zero', () => {
      const state = createInitialCognitionState({ errorStress: 0.01 });
      const next = reduceDecay(state, 10000);
      expect(next.errorStress).toBeGreaterThanOrEqual(0);
    });
  });
});
