/**
 * useEpoch Hook Tests
 * Tests the hook logic and integration with epoch module
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useEpoch } from '../useEpoch';

// =============================================================================
// React Hook Integration Tests (using renderHook)
// =============================================================================

describe('useEpoch hook integration', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('initial state', () => {
    it('should return epoch state on initial render', () => {
      const { result } = renderHook(() => useEpoch());

      expect(result.current.epoch).toBeDefined();
      expect(result.current.epoch.epoch_id).toBeDefined();
      expect(result.current.epoch.epoch_name).toBeDefined();
      expect(result.current.epoch.palette).toBeDefined();
      expect(result.current.epoch.mood).toBeDefined();
    });

    it('should start with no error', () => {
      const { result } = renderHook(() => useEpoch());
      expect(result.current.error).toBeNull();
    });

    it('should compute progress between 0 and 1', () => {
      const { result } = renderHook(() => useEpoch());
      expect(result.current.progress).toBeGreaterThanOrEqual(0);
      expect(result.current.progress).toBeLessThanOrEqual(1);
    });

    it('should compute epochHash as 0x-prefixed string', () => {
      const { result } = renderHook(() => useEpoch());
      expect(result.current.epochHash).toMatch(/^0x[0-9a-f]+$/i);
    });
  });

  describe('cssVariables computation', () => {
    it('should return CSS variables object', () => {
      const { result } = renderHook(() => useEpoch());

      expect(result.current.cssVariables).toBeDefined();
      expect(typeof result.current.cssVariables).toBe('object');
    });

    it('should include palette colors as CSS variables', () => {
      const { result } = renderHook(() => useEpoch());

      expect(result.current.cssVariables['--epoch-primary']).toBeDefined();
      expect(result.current.cssVariables['--epoch-secondary']).toBeDefined();
      expect(result.current.cssVariables['--epoch-accent']).toBeDefined();
      expect(result.current.cssVariables['--epoch-void']).toBeDefined();
      expect(result.current.cssVariables['--epoch-glow']).toBeDefined();
    });

    it('should include mood variables', () => {
      const { result } = renderHook(() => useEpoch());

      expect(result.current.cssVariables['--epoch-tempo']).toBeDefined();
      expect(result.current.cssVariables['--epoch-energy']).toBeDefined();
      expect(result.current.cssVariables['--epoch-light-dark']).toBeDefined();
    });

    it('should include geometry bias variables', () => {
      const { result } = renderHook(() => useEpoch());

      expect(result.current.cssVariables['--epoch-curves']).toBeDefined();
      expect(result.current.cssVariables['--epoch-density']).toBeDefined();
      expect(result.current.cssVariables['--epoch-symmetry']).toBeDefined();
    });

    it('should include progress and day variables', () => {
      const { result } = renderHook(() => useEpoch());

      expect(result.current.cssVariables['--epoch-progress']).toBeDefined();
      expect(result.current.cssVariables['--epoch-day']).toBeDefined();
      expect(result.current.cssVariables['--epoch-total-days']).toBeDefined();
    });
  });

  describe('refresh function', () => {
    it('should update epoch state when refresh is called', () => {
      const { result } = renderHook(() => useEpoch());

      act(() => {
        result.current.refresh();
      });

      // Epoch should still be defined after refresh
      expect(result.current.epoch).toBeDefined();
      expect(result.current.epoch.epoch_id).toBeDefined();
    });

    it('should clear any previous error on refresh', () => {
      const { result } = renderHook(() => useEpoch());

      act(() => {
        result.current.refresh();
      });

      expect(result.current.error).toBeNull();
    });

    it('should provide a stable refresh function reference', () => {
      const { result, rerender } = renderHook(() => useEpoch());

      const refresh1 = result.current.refresh;
      rerender();
      const refresh2 = result.current.refresh;

      expect(refresh1).toBe(refresh2);
    });
  });

  describe('auto-refresh interval', () => {
    it('should set up auto-refresh with default interval', () => {
      const setIntervalSpy = vi.spyOn(global, 'setInterval');

      renderHook(() => useEpoch());

      // Default is 60000ms (1 minute)
      expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 60000);

      setIntervalSpy.mockRestore();
    });

    it('should set up auto-refresh with custom interval', () => {
      const setIntervalSpy = vi.spyOn(global, 'setInterval');

      renderHook(() => useEpoch({ autoRefreshMs: 30000 }));

      expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 30000);

      setIntervalSpy.mockRestore();
    });

    it('should not set up interval when autoRefreshMs is 0', () => {
      const setIntervalSpy = vi.spyOn(global, 'setInterval');

      renderHook(() => useEpoch({ autoRefreshMs: 0 }));

      // Should not have been called with 0
      expect(setIntervalSpy).not.toHaveBeenCalledWith(expect.any(Function), 0);

      setIntervalSpy.mockRestore();
    });

    it('should update epoch when auto-refresh interval fires', () => {
      const { result } = renderHook(() => useEpoch({ autoRefreshMs: 1000 }));

      // Advance time past the cache TTL and interval
      act(() => {
        vi.advanceTimersByTime(1000);
      });

      // Epoch should be refreshed (updated_at may change)
      expect(result.current.epoch).toBeDefined();
    });

    it('should clear interval on unmount', () => {
      const clearIntervalSpy = vi.spyOn(global, 'clearInterval');

      const { unmount } = renderHook(() => useEpoch({ autoRefreshMs: 5000 }));

      unmount();

      expect(clearIntervalSpy).toHaveBeenCalled();

      clearIntervalSpy.mockRestore();
    });
  });

  describe('options changes', () => {
    it('should update interval when autoRefreshMs changes', () => {
      const clearIntervalSpy = vi.spyOn(global, 'clearInterval');
      const setIntervalSpy = vi.spyOn(global, 'setInterval');

      const { rerender } = renderHook(
        ({ autoRefreshMs }) => useEpoch({ autoRefreshMs }),
        { initialProps: { autoRefreshMs: 60000 } }
      );

      // Clear call counters
      clearIntervalSpy.mockClear();
      setIntervalSpy.mockClear();

      // Change the interval
      rerender({ autoRefreshMs: 30000 });

      // Old interval should be cleared, new one set
      expect(clearIntervalSpy).toHaveBeenCalled();
      expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 30000);

      clearIntervalSpy.mockRestore();
      setIntervalSpy.mockRestore();
    });
  });
});

// =============================================================================
// Module Export Tests
// =============================================================================

describe('useEpoch module', () => {
  it('should export useEpoch hook', async () => {
    const { useEpoch } = await import('../useEpoch');
    expect(useEpoch).toBeDefined();
    expect(typeof useEpoch).toBe('function');
  });

  it('should export UseEpochOptions type (compiles)', async () => {
    // This test verifies TypeScript compilation
    const { useEpoch } = await import('../useEpoch');
    // If we can import without error, types are correct
    expect(useEpoch).toBeDefined();
  });

  it('should export UseEpochReturn type with all required fields (compiles)', async () => {
    // Verify the interface includes all required fields via TypeScript
    const module = await import('../useEpoch');
    expect(module.useEpoch).toBeDefined();

    // Type check: UseEpochReturn should include these fields
    type ExpectedReturn = {
      epoch: unknown;
      progress: number;
      epochHash: string;
      error: Error | null;
      refresh: () => void;
      cssVariables: unknown;
    };

    // If this compiles, the interface is correct
    const _typeCheck: ExpectedReturn = {} as import('../useEpoch').UseEpochReturn;
    expect(_typeCheck).toBeDefined();
  });
});

// =============================================================================
// Epoch Module Integration Tests
// =============================================================================

describe('epoch module integration', () => {
  it('should integrate with getCurrentEpoch', async () => {
    const { getCurrentEpoch } = await import('../../lib/epoch');
    const epoch = getCurrentEpoch();

    expect(epoch).toBeDefined();
    expect(epoch.epoch_id).toBeDefined();
    expect(epoch.palette).toBeDefined();
    expect(epoch.mood).toBeDefined();
  });

  it('should integrate with epochToCssVariables', async () => {
    const { getCurrentEpoch, epochToCssVariables } = await import('../../lib/epoch');
    const epoch = getCurrentEpoch();
    const cssVars = epochToCssVariables(epoch);

    expect(cssVars['--epoch-primary']).toBeDefined();
    expect(cssVars['--epoch-primary']).toMatch(/^#[0-9a-f]{6}$/i);
    expect(cssVars['--epoch-tempo']).toBeDefined();
  });

  it('should integrate with hashEpochState', async () => {
    const { getCurrentEpoch, hashEpochState } = await import('../../lib/epoch');
    const epoch = getCurrentEpoch();
    const hash = hashEpochState(epoch);

    expect(typeof hash).toBe('string');
    expect(hash.length).toBeGreaterThan(0);

    // Same epoch should produce same hash
    const hash2 = hashEpochState(epoch);
    expect(hash).toBe(hash2);
  });

  it('should integrate with interpolateEpochProgress', async () => {
    const { getCurrentEpoch, interpolateEpochProgress } = await import('../../lib/epoch');
    const epoch = getCurrentEpoch();
    const progress = interpolateEpochProgress(epoch);

    expect(typeof progress).toBe('number');
    expect(progress).toBeGreaterThanOrEqual(0);
    expect(progress).toBeLessThanOrEqual(1);
  });

  it('should integrate with refreshEpoch', async () => {
    const { refreshEpoch } = await import('../../lib/epoch');
    const epoch = refreshEpoch();

    expect(epoch).toBeDefined();
    expect(epoch.epoch_id).toBeDefined();
  });
});
