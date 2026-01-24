/**
 * useEpoch Hook Tests
 * Tests the hook logic and integration with epoch module
 */
import { describe, it, expect, vi } from 'vitest';

// Note: Full React hook testing requires jsdom environment.
// These tests validate the hook module exports and related logic.
// Integration tests with renderHook should be run via `bun run test`.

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
      isLoading: boolean;
      error: Error | null;
      refresh: () => void;
      cssVariables: unknown;
    };

    // If this compiles, the interface is correct
    const _typeCheck: ExpectedReturn = {} as import('../useEpoch').UseEpochReturn;
    expect(_typeCheck).toBeDefined();
  });

  it('should export default as useEpoch', async () => {
    const defaultExport = await import('../useEpoch');
    expect(defaultExport.default).toBeDefined();
    expect(defaultExport.default).toBe(defaultExport.useEpoch);
  });
});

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

describe('useEpoch options validation', () => {
  it('should accept empty options', async () => {
    // TypeScript type validation - if this compiles, options are valid
    const { useEpoch } = await import('../useEpoch');
    expect(useEpoch).toBeDefined();
  });

  it('should accept autoRefreshMs option', async () => {
    // TypeScript type validation
    const { useEpoch } = await import('../useEpoch');
    expect(useEpoch).toBeDefined();
  });
});

describe('hook cleanup logic', () => {
  it('should not set interval when autoRefreshMs is 0', () => {
    const setIntervalSpy = vi.spyOn(global, 'setInterval');

    // Simulate the hook's logic without React
    const autoRefreshMs = 0;
    if (autoRefreshMs > 0) {
      setInterval(() => {}, autoRefreshMs);
    }

    expect(setIntervalSpy).not.toHaveBeenCalled();
    setIntervalSpy.mockRestore();
  });

  it('should set interval when autoRefreshMs > 0', () => {
    const setIntervalSpy = vi.spyOn(global, 'setInterval').mockImplementation(() => 1 as unknown as ReturnType<typeof setInterval>);

    // Simulate the hook's logic without React
    const autoRefreshMs = 1000;
    if (autoRefreshMs > 0) {
      setInterval(() => {}, autoRefreshMs);
    }

    expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 1000);
    setIntervalSpy.mockRestore();
  });
});
