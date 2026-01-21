import { describe, it, expect, vi } from 'vitest';
import { CognitionController } from '../controller.js';

describe('CognitionController', () => {
  it('initializes with default state', () => {
    const controller = new CognitionController();
    const state = controller.getState();
    expect(state.mode).toBe('idle');
    expect(state.personaAnchor).toBe(1);
  });

  it('accepts initial state overrides', () => {
    const controller = new CognitionController({
      initial: { mode: 'listening', workload: 0.5 },
    });
    const state = controller.getState();
    expect(state.mode).toBe('listening');
    expect(state.workload).toBe(0.5);
  });

  it('handles events and updates state', () => {
    const controller = new CognitionController();
    controller.handleEvent({ type: 'run.started', runId: 'r1' });
    const state = controller.getState();
    expect(state.mode).toBe('deliberating');
    expect(state.focusRunId).toBe('r1');
  });

  it('tick advances decay', () => {
    const controller = new CognitionController({
      initial: { errorStress: 0.5 },
    });
    controller.tick(1000);
    const state = controller.getState();
    expect(state.errorStress).toBeLessThan(0.5);
  });

  it('emits change events', () => {
    const controller = new CognitionController();
    const handler = vi.fn();
    controller.on('change', handler);
    controller.handleEvent({ type: 'ui.input_received' });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('getEmotionTarget returns anchor and AVO', () => {
    const controller = new CognitionController({
      initial: { mode: 'listening' },
    });
    const target = controller.getEmotionTarget();
    expect(target.anchor).toBe('listening');
    expect(target.avo).toBeDefined();
  });
});
