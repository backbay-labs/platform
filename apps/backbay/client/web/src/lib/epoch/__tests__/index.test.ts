import { describe, it, expect } from 'vitest';

describe('Epoch Module Exports', () => {
  it('should export all type definitions', async () => {
    const epochModule = await import('../index');

    // Types are checked at compile time, but we verify createDefaultEpoch works
    expect(epochModule.createDefaultEpoch).toBeDefined();
    expect(typeof epochModule.createDefaultEpoch).toBe('function');

    // Verify EPOCH_DEFAULTS export
    expect(epochModule.EPOCH_DEFAULTS).toBeDefined();
    expect(epochModule.EPOCH_DEFAULTS.palette).toBeDefined();
  });

  it('should export state utilities', async () => {
    const epochModule = await import('../index');

    expect(epochModule.getCurrentEpoch).toBeDefined();
    expect(epochModule.getEpochSnapshot).toBeDefined();
    expect(epochModule.hashEpochState).toBeDefined();
    expect(epochModule.interpolateEpochProgress).toBeDefined();
  });

  it('should export CSS utilities', async () => {
    const epochModule = await import('../index');

    expect(epochModule.epochToCssVariables).toBeDefined();
    expect(epochModule.applyEpochTheme).toBeDefined();
    expect(epochModule.generateEpochGradient).toBeDefined();
    expect(epochModule.CSS_VAR_PREFIX).toBe('--baia-epoch');
  });

  it('should work with named imports', async () => {
    const {
      createDefaultEpoch,
      getCurrentEpoch,
      epochToCssVariables,
      EPOCH_DEFAULTS,
    } = await import('../index');

    expect(createDefaultEpoch).toBeDefined();
    expect(getCurrentEpoch).toBeDefined();
    expect(epochToCssVariables).toBeDefined();
    expect(EPOCH_DEFAULTS).toBeDefined();
  });

  it('should allow creating and processing epoch', async () => {
    const {
      createDefaultEpoch,
      epochToCssVariables,
      hashEpochState,
    } = await import('../index');

    const epoch = createDefaultEpoch();
    const cssVars = epochToCssVariables(epoch);
    const hash = hashEpochState(epoch);

    expect(cssVars['--baia-epoch-primary']).toBeDefined();
    expect(hash).toMatch(/^0x/);
  });
});
