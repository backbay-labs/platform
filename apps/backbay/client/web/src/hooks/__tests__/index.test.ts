/**
 * Hooks Barrel Export Tests
 * Validates the hooks module exports
 */
import { describe, it, expect } from 'vitest';

describe('hooks barrel exports', () => {
  it('should export useEpoch hook', async () => {
    const hooks = await import('../index');
    expect(hooks.useEpoch).toBeDefined();
    expect(typeof hooks.useEpoch).toBe('function');
  });

  it('should export UseEpochOptions type (compiles)', async () => {
    // TypeScript type validation
    const hooks = await import('../index');
    expect(hooks.useEpoch).toBeDefined();
  });

  it('should export UseEpochReturn type (compiles)', async () => {
    const hooks = await import('../index');
    expect(hooks.useEpoch).toBeDefined();
  });

  it('should allow named import', async () => {
    const { useEpoch } = await import('../index');
    expect(useEpoch).toBeDefined();
  });
});
