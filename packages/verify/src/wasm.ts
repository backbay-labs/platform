/**
 * WASM module loader
 */

import type { CyntraTrustWasm } from './types';

let wasmInstance: CyntraTrustWasm | null = null;
let initPromise: Promise<void> | null = null;

/**
 * Initialize the WASM module.
 * Must be called before any verification functions.
 * Safe to call multiple times - subsequent calls return immediately.
 *
 * @example
 * ```ts
 * import { initWasm } from '@cyntra/verify';
 * await initWasm();
 * ```
 */
export async function initWasm(): Promise<void> {
  if (wasmInstance) return;

  // Prevent multiple parallel initializations
  if (initPromise) {
    await initPromise;
    return;
  }

  initPromise = (async () => {
    try {
      // Dynamic import for tree-shaking
      const wasm = await import('../wasm/cyntra_trust_wasm.js');
      await wasm.default();
      wasmInstance = wasm as unknown as CyntraTrustWasm;
    } catch (error) {
      initPromise = null;
      throw error;
    }
  })();

  await initPromise;
}

/**
 * Check if WASM is initialized
 */
export function isWasmInitialized(): boolean {
  return wasmInstance !== null;
}

/**
 * Get the initialized WASM instance.
 * Throws if initWasm() hasn't been called.
 *
 * @internal
 */
export function getWasm(): CyntraTrustWasm {
  if (!wasmInstance) {
    throw new Error(
      '@cyntra/verify: WASM not initialized. Call initWasm() first.',
    );
  }
  return wasmInstance;
}

/**
 * Get WASM module version
 */
export function getWasmVersion(): string {
  return getWasm().version();
}
