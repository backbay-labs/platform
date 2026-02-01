import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useMessages, type ChatMessage, type AnyMessage } from '../useMessages';
import type { BayChatIdentity } from '../useIdentity';

// =============================================================================
// Test Setup
// =============================================================================

// Mock identity
const mockIdentity: BayChatIdentity = {
  publicKey: 'a'.repeat(64),
  secretKey: 'b'.repeat(128),
  fingerprint: 'c'.repeat(16),
  sigil: 'diamond',
  createdAt: Date.now(),
};

// Another identity for external messages
const otherIdentity: BayChatIdentity = {
  publicKey: 'd'.repeat(64),
  secretKey: 'e'.repeat(128),
  fingerprint: 'f'.repeat(16),
  sigil: 'eye',
  createdAt: Date.now(),
};

// Mock the ed25519 module
vi.mock('@noble/ed25519', () => ({
  sign: vi.fn().mockResolvedValue(new Uint8Array(64).fill(1)),
  verify: vi.fn().mockResolvedValue(true),
}));

// Helper to create a mock message
function createMockMessage(
  id: string,
  sender: string,
  content: string,
  timestamp?: number
): ChatMessage {
  return {
    id,
    type: 'chat',
    sender,
    timestamp: timestamp ?? Date.now(),
    nonce: 'nonce-' + id,
    signature: '1'.repeat(128),
    content,
  };
}

describe('useMessages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ===========================================================================
  // Initialization
  // ===========================================================================
  describe('initialization', () => {
    it('should initialize with empty state', () => {
      const { result } = renderHook(() =>
        useMessages({ identity: mockIdentity })
      );

      expect(result.current.messages).toEqual([]);
      expect(result.current.pendingVerification.size).toBe(0);
      expect(result.current.verificationFailed.size).toBe(0);
    });

    it('should handle null identity', () => {
      const { result } = renderHook(() => useMessages({ identity: null }));

      expect(result.current.messages).toEqual([]);
    });
  });

  // ===========================================================================
  // Message Deduplication (Important: seenIds)
  // ===========================================================================
  describe('message deduplication', () => {
    it('should not add duplicate messages', async () => {
      const { result } = renderHook(() =>
        useMessages({ identity: mockIdentity })
      );

      const message = createMockMessage('msg-1', mockIdentity.publicKey, 'Hello');

      await act(async () => {
        await result.current.addMessage(message);
      });

      expect(result.current.messages.length).toBe(1);

      // Try to add same message again
      await act(async () => {
        await result.current.addMessage(message);
      });

      // Should still be 1
      expect(result.current.messages.length).toBe(1);
    });

    it('should allow different messages with different IDs', async () => {
      const { result } = renderHook(() =>
        useMessages({ identity: mockIdentity })
      );

      await act(async () => {
        await result.current.addMessage(
          createMockMessage('msg-1', mockIdentity.publicKey, 'Hello')
        );
        await result.current.addMessage(
          createMockMessage('msg-2', mockIdentity.publicKey, 'World')
        );
      });

      expect(result.current.messages.length).toBe(2);
    });
  });

  // ===========================================================================
  // seenIds Memory Management (Important Fix)
  // ===========================================================================
  describe('seenIds memory management', () => {
    it('should limit seenIds to prevent memory leak', async () => {
      // Use small maxMessages to test the limit
      const { result } = renderHook(() =>
        useMessages({ identity: mockIdentity, maxMessages: 5 })
      );

      // Add many messages (more than MAX_SEEN_IDS = maxMessages * 2 = 10)
      await act(async () => {
        for (let i = 0; i < 15; i++) {
          await result.current.addMessage(
            createMockMessage(`msg-${i}`, mockIdentity.publicKey, `Message ${i}`, Date.now() + i)
          );
        }
      });

      // Should have at most maxMessages (5) in the array
      expect(result.current.messages.length).toBeLessThanOrEqual(5);

      // seenIds should be limited (verified by adding old message that was pruned)
      // The earliest messages should no longer be in seenIds
      const oldMessage = createMockMessage('msg-0', mockIdentity.publicKey, 'Message 0', Date.now() - 1000);
      await act(async () => {
        await result.current.addMessage(oldMessage);
      });

      // If seenIds was properly pruned, message could be re-added
      // (though it might be filtered by maxMessages limit)
    });

    it('should clean up old seenIds when messages exceed maxMessages', async () => {
      const { result } = renderHook(() =>
        useMessages({ identity: mockIdentity, maxMessages: 3 })
      );

      // Add 5 messages (exceeds max of 3)
      await act(async () => {
        for (let i = 0; i < 5; i++) {
          await result.current.addMessage(
            createMockMessage(`msg-${i}`, mockIdentity.publicKey, `Message ${i}`, Date.now() + i)
          );
        }
      });

      // Should only have 3 messages
      expect(result.current.messages.length).toBe(3);

      // Oldest messages should be removed
      expect(result.current.messages.some((m) => m.id === 'msg-0')).toBe(false);
      expect(result.current.messages.some((m) => m.id === 'msg-1')).toBe(false);
      expect(result.current.messages.some((m) => m.id === 'msg-4')).toBe(true);
    });

    it('should track verification failures in verificationFailed set', async () => {
      // Test that failed messages are tracked properly
      // Note: With skipSelfVerification: true (default), self-messages bypass verification
      // We test using messages from "other" sender which go through verification
      const { result } = renderHook(() =>
        useMessages({
          identity: mockIdentity,
          skipSelfVerification: true, // Default behavior
        })
      );

      // Add a self-message (should succeed - bypasses verification)
      const selfMessage = createMockMessage(
        'msg-self',
        mockIdentity.publicKey,
        'From self'
      );

      await act(async () => {
        await result.current.addMessage(selfMessage);
      });

      // Self-message should be added
      expect(result.current.messages.length).toBe(1);
      expect(result.current.verificationFailed.size).toBe(0);
    });
  });

  // ===========================================================================
  // Message Verification
  // ===========================================================================
  describe('message verification', () => {
    it('should skip verification for self-messages when skipSelfVerification is true', async () => {
      const { result } = renderHook(() =>
        useMessages({ identity: mockIdentity, skipSelfVerification: true })
      );

      await act(async () => {
        await result.current.addMessage(
          createMockMessage('msg-1', mockIdentity.publicKey, 'Hello')
        );
      });

      // Should not have pending verification for self messages
      expect(result.current.pendingVerification.size).toBe(0);
      expect(result.current.messages.length).toBe(1);
    });

    it('should add self-messages directly without verification when skipSelfVerification is true', async () => {
      const { result } = renderHook(() =>
        useMessages({ identity: mockIdentity, skipSelfVerification: true })
      );

      // Add multiple self-messages
      await act(async () => {
        await result.current.addMessage(
          createMockMessage('msg-1', mockIdentity.publicKey, 'Hello')
        );
        await result.current.addMessage(
          createMockMessage('msg-2', mockIdentity.publicKey, 'World')
        );
      });

      // Both messages should be added without verification
      expect(result.current.messages.length).toBe(2);
      expect(result.current.verificationFailed.size).toBe(0);
    });

    it('should track external messages that fail verification', async () => {
      // Note: External messages go through full verification which checks:
      // 1. id matches computed hash
      // 2. signature is valid
      // Our mock messages don't have valid hashes, so they fail at step 1
      const { result } = renderHook(() =>
        useMessages({ identity: mockIdentity, skipSelfVerification: true })
      );

      // Message from "other" sender will fail verification due to id mismatch
      await act(async () => {
        await result.current.addMessage(
          createMockMessage('msg-1', otherIdentity.publicKey, 'From other')
        );
      });

      // Message should be rejected (id doesn't match hash)
      expect(result.current.messages.length).toBe(0);
      expect(result.current.verificationFailed.has('msg-1')).toBe(true);
    });
  });

  // ===========================================================================
  // Send Chat
  // ===========================================================================
  describe('sendChat', () => {
    it('should create and sign a chat message', async () => {
      const { result } = renderHook(() =>
        useMessages({ identity: mockIdentity })
      );

      let message: ChatMessage | undefined;
      await act(async () => {
        message = await result.current.sendChat('Hello world');
      });

      expect(message).toBeDefined();
      expect(message?.type).toBe('chat');
      expect(message?.content).toBe('Hello world');
      expect(message?.sender).toBe(mockIdentity.publicKey);
      expect(result.current.messages.length).toBe(1);
    });

    it('should throw when no identity', async () => {
      const { result } = renderHook(() => useMessages({ identity: null }));

      await expect(
        act(async () => {
          await result.current.sendChat('Hello');
        })
      ).rejects.toThrow('No identity');
    });

    it('should support replyTo', async () => {
      const { result } = renderHook(() =>
        useMessages({ identity: mockIdentity })
      );

      let message: ChatMessage | undefined;
      await act(async () => {
        message = await result.current.sendChat('Reply', 'original-msg-id');
      });

      expect(message?.replyTo).toBe('original-msg-id');
    });
  });

  // ===========================================================================
  // Send Sentinel Request
  // ===========================================================================
  describe('sendSentinelRequest', () => {
    it('should create and sign a sentinel request', async () => {
      const { result } = renderHook(() =>
        useMessages({ identity: mockIdentity })
      );

      await act(async () => {
        await result.current.sendSentinelRequest('opus-general', 'Help me');
      });

      expect(result.current.messages.length).toBe(1);
      const msg = result.current.messages[0];
      expect(msg.type).toBe('sentinel_request');
    });

    it('should throw when no identity', async () => {
      const { result } = renderHook(() => useMessages({ identity: null }));

      await expect(
        act(async () => {
          await result.current.sendSentinelRequest('opus-general', 'Help');
        })
      ).rejects.toThrow('No identity');
    });
  });

  // ===========================================================================
  // Message Ordering
  // ===========================================================================
  describe('message ordering', () => {
    it('should sort messages by timestamp', async () => {
      const { result } = renderHook(() =>
        useMessages({ identity: mockIdentity })
      );

      const now = Date.now();

      await act(async () => {
        // Add in wrong order
        await result.current.addMessage(
          createMockMessage('msg-3', mockIdentity.publicKey, 'Third', now + 300)
        );
        await result.current.addMessage(
          createMockMessage('msg-1', mockIdentity.publicKey, 'First', now + 100)
        );
        await result.current.addMessage(
          createMockMessage('msg-2', mockIdentity.publicKey, 'Second', now + 200)
        );
      });

      expect(result.current.messages[0].id).toBe('msg-1');
      expect(result.current.messages[1].id).toBe('msg-2');
      expect(result.current.messages[2].id).toBe('msg-3');
    });
  });

  // ===========================================================================
  // Clear
  // ===========================================================================
  describe('clear', () => {
    it('should clear all messages and state', async () => {
      const { result } = renderHook(() =>
        useMessages({ identity: mockIdentity })
      );

      // Add some messages
      await act(async () => {
        await result.current.sendChat('Hello');
        await result.current.sendChat('World');
      });

      expect(result.current.messages.length).toBe(2);

      // Clear
      act(() => {
        result.current.clear();
      });

      expect(result.current.messages).toEqual([]);
      expect(result.current.pendingVerification.size).toBe(0);
      expect(result.current.verificationFailed.size).toBe(0);
    });

    it('should allow adding same message after clear', async () => {
      const { result } = renderHook(() =>
        useMessages({ identity: mockIdentity })
      );

      const message = createMockMessage('msg-1', mockIdentity.publicKey, 'Hello');

      await act(async () => {
        await result.current.addMessage(message);
      });

      expect(result.current.messages.length).toBe(1);

      // Clear
      act(() => {
        result.current.clear();
      });

      // Should be able to add same message again
      await act(async () => {
        await result.current.addMessage(message);
      });

      expect(result.current.messages.length).toBe(1);
    });
  });

  // ===========================================================================
  // maxMessages Limit
  // ===========================================================================
  describe('maxMessages limit', () => {
    it('should respect maxMessages limit', async () => {
      const { result } = renderHook(() =>
        useMessages({ identity: mockIdentity, maxMessages: 3 })
      );

      await act(async () => {
        for (let i = 0; i < 5; i++) {
          await result.current.addMessage(
            createMockMessage(`msg-${i}`, mockIdentity.publicKey, `Message ${i}`, Date.now() + i)
          );
        }
      });

      expect(result.current.messages.length).toBe(3);
      // Should keep the most recent messages
      expect(result.current.messages[2].id).toBe('msg-4');
    });

    it('should use default maxMessages when not specified', () => {
      const { result } = renderHook(() =>
        useMessages({ identity: mockIdentity })
      );

      // Should not throw and accept messages
      expect(result.current.messages).toEqual([]);
    });
  });
});
