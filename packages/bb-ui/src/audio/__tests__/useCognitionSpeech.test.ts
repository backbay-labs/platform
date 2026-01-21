import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useCognitionSpeech } from '../hooks/useCognitionSpeech.js';

describe('useCognitionSpeech', () => {
  const mockProvider = {
    providerId: 'mock',
    synthesizeSpeech: vi.fn().mockResolvedValue({
      audio: new Blob(['test'], { type: 'audio/wav' }),
      artifact: {
        id: 'a1',
        format: 'wav',
        sha256: 'abc',
        durationMs: 1000,
      },
    }),
  };

  const mockVoices = {
    get: (id: string) =>
      id === 'v1'
        ? { voiceId: 'v1', licenseCategory: 'cc0' as const, tags: ['default'] }
        : null,
    list: () => [{ voiceId: 'v1', licenseCategory: 'cc0' as const, tags: ['default'] }],
  };

  const baseOptions = {
    provider: mockProvider,
    voices: mockVoices,
    policy: { safetyMode: false, voiceCloningAllowed: false },
  };

  it('provides cognition state and speak function', () => {
    const { result } = renderHook(() =>
      useCognitionSpeech({ ...baseOptions, autoTick: false })
    );

    expect(result.current.cognition.mode).toBe('idle');
    expect(typeof result.current.speak).toBe('function');
  });

  it('uses cognition state when speaking', async () => {
    const { result } = renderHook(() =>
      useCognitionSpeech({ ...baseOptions, autoTick: false })
    );

    act(() => {
      result.current.emitCognition({ type: 'run.started', runId: 'r1' });
    });

    expect(result.current.cognition.mode).toBe('deliberating');
  });
});
