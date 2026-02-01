import { describe, it, expect } from 'vitest';
import * as hooks from '../index';

describe('Baia hooks barrel export', () => {
  it('should export useSigilAudio hook', () => {
    expect(hooks.useSigilAudio).toBeTypeOf('function');
  });

  it('should export useSigilAudio types', () => {
    // Type check - these should be available as types
    type State = hooks.SigilAudioState;
    type Actions = hooks.SigilAudioActions;

    // Runtime check for function existence
    expect(typeof hooks.useSigilAudio).toBe('function');
  });
});
