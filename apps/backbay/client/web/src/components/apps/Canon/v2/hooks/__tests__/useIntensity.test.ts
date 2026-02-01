import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useIntensity } from '../useIntensity';

const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
const originalCancelAnimationFrame = globalThis.cancelAnimationFrame;

describe('useIntensity', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    globalThis.requestAnimationFrame = () => 0;
    globalThis.cancelAnimationFrame = () => {};
  });

  afterEach(() => {
    vi.useRealTimers();
    globalThis.requestAnimationFrame = originalRequestAnimationFrame;
    globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
  });

  it('accumulates session word count across edits', () => {
    const { result, rerender } = renderHook(
      ({ content }) => useIntensity({ content, isActive: true }),
      { initialProps: { content: '' } }
    );

    act(() => {
      rerender({ content: 'Hello world' });
      vi.advanceTimersByTime(150);
    });

    expect(result.current.signals.sessionWordCount).toBe(2);

    act(() => {
      rerender({ content: 'Hello world again' });
      vi.advanceTimersByTime(150);
    });

    expect(result.current.signals.sessionWordCount).toBe(3);
  });
});
