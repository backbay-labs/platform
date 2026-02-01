import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSentinel, KNOWN_SENTINELS } from '../useSentinel';
import type { BayChatIdentity } from '../useIdentity';

// =============================================================================
// Test Setup
// =============================================================================

// Mock identity for testing
const mockIdentity: BayChatIdentity = {
  publicKey: 'a'.repeat(64),
  secretKey: 'b'.repeat(128),
  fingerprint: 'c'.repeat(16),
  sigil: 'diamond',
  createdAt: Date.now(),
};

// Mock the ed25519 module
vi.mock('@noble/ed25519', () => ({
  sign: vi.fn().mockResolvedValue(new Uint8Array(64).fill(1)),
  verify: vi.fn().mockResolvedValue(true),
}));

describe('useSentinel', () => {
  // ===========================================================================
  // Initialization
  // ===========================================================================
  describe('initialization', () => {
    it('should initialize with empty state', () => {
      const { result } = renderHook(() =>
        useSentinel({ identity: mockIdentity })
      );

      expect(result.current.pending.size).toBe(0);
      expect(result.current.responses).toEqual([]);
      expect(result.current.error).toBe(null);
    });

    it('should provide all expected functions', () => {
      const { result } = renderHook(() =>
        useSentinel({ identity: mockIdentity })
      );

      expect(typeof result.current.sendRequest).toBe('function');
      expect(typeof result.current.cancelRequest).toBe('function');
      expect(typeof result.current.clearResponses).toBe('function');
      expect(typeof result.current.getSentinel).toBe('function');
    });

    it('should provide getSentinel function that returns sentinel info', () => {
      const { result } = renderHook(() =>
        useSentinel({ identity: mockIdentity })
      );

      const sentinel = result.current.getSentinel('opus-general');
      expect(sentinel).toBeDefined();
      expect(sentinel?.name).toBe('Opus');
      expect(sentinel?.capabilities).toContain('chat');
    });

    it('should return undefined for unknown sentinel', () => {
      const { result } = renderHook(() =>
        useSentinel({ identity: mockIdentity })
      );

      const sentinel = result.current.getSentinel('unknown-sentinel');
      expect(sentinel).toBeUndefined();
    });
  });

  // ===========================================================================
  // Send Request - Error Cases
  // ===========================================================================
  describe('sendRequest error handling', () => {
    it('should set error when identity is missing', async () => {
      const { result } = renderHook(() =>
        useSentinel({ identity: null as unknown as BayChatIdentity })
      );

      let error: Error | undefined;
      try {
        await act(async () => {
          await result.current.sendRequest('opus-general', 'Hello');
        });
      } catch (e) {
        error = e as Error;
      }

      expect(error?.message).toContain('identity');
    });

    it('should set error for unknown sentinel', async () => {
      const { result } = renderHook(() =>
        useSentinel({ identity: mockIdentity })
      );

      let error: Error | undefined;
      try {
        await act(async () => {
          await result.current.sendRequest('unknown-sentinel', 'Hello');
        });
      } catch (e) {
        error = e as Error;
      }

      expect(error?.message).toContain('Unknown sentinel');
    });
  });

  // ===========================================================================
  // Clear Responses
  // ===========================================================================
  describe('clearResponses', () => {
    it('should clear responses array', () => {
      const { result } = renderHook(() =>
        useSentinel({ identity: mockIdentity })
      );

      // Manually verify clearResponses function exists and works
      act(() => {
        result.current.clearResponses();
      });

      expect(result.current.responses).toEqual([]);
    });
  });

  // ===========================================================================
  // Known Sentinels Registry
  // ===========================================================================
  describe('KNOWN_SENTINELS', () => {
    it('should have expected sentinels', () => {
      expect(KNOWN_SENTINELS['opus-general']).toBeDefined();
      expect(KNOWN_SENTINELS['sonnet-fast']).toBeDefined();
      expect(KNOWN_SENTINELS['haiku-minimal']).toBeDefined();
      expect(KNOWN_SENTINELS['specialist-code']).toBeDefined();
      expect(KNOWN_SENTINELS['specialist-research']).toBeDefined();
    });

    it('should have required properties for each sentinel', () => {
      Object.values(KNOWN_SENTINELS).forEach((sentinel) => {
        expect(sentinel.id).toBeDefined();
        expect(sentinel.name).toBeDefined();
        expect(sentinel.description).toBeDefined();
        expect(sentinel.publicKey).toBeDefined();
        expect(sentinel.capabilities).toBeInstanceOf(Array);
        expect(sentinel.publicKey).toHaveLength(64); // 32 bytes hex encoded
      });
    });

    it('should have unique IDs for all sentinels', () => {
      const ids = Object.values(KNOWN_SENTINELS).map((s) => s.id);
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(ids.length);
    });

    it('should have unique public keys for all sentinels', () => {
      const keys = Object.values(KNOWN_SENTINELS).map((s) => s.publicKey);
      const uniqueKeys = new Set(keys);
      expect(uniqueKeys.size).toBe(keys.length);
    });
  });

  // ===========================================================================
  // Hook Options
  // ===========================================================================
  describe('hook options', () => {
    it('should accept custom timeoutMs option', () => {
      const { result } = renderHook(() =>
        useSentinel({ identity: mockIdentity, timeoutMs: 60000 })
      );

      expect(result.current).toBeDefined();
    });

    it('should accept custom maxRetries option', () => {
      const { result } = renderHook(() =>
        useSentinel({ identity: mockIdentity, maxRetries: 5 })
      );

      expect(result.current).toBeDefined();
    });

    it('should accept custom retryDelayMs option', () => {
      const { result } = renderHook(() =>
        useSentinel({ identity: mockIdentity, retryDelayMs: 2000 })
      );

      expect(result.current).toBeDefined();
    });
  });
});
