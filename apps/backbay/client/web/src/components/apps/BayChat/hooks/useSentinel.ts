/**
 * React hook for BayChat sentinel interactions
 *
 * Handles sending requests to AI sentinels and receiving signed responses.
 * Local implementation that will be replaced with @glia/baychat-react
 * once packages are properly linked.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import * as ed from '@noble/ed25519';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';
import type { BayChatIdentity } from './useIdentity';
import type { ChatMessage, SentinelRequest, SentinelResponse } from './useMessages';

// =============================================================================
// Types
// =============================================================================

export interface SentinelInfo {
  id: string;
  name: string;
  description: string;
  publicKey: string;
  capabilities: string[];
  avatarUrl?: string;
}

export interface PendingSentinelRequest {
  request: SentinelRequest;
  sentAt: number;
  retryCount: number;
  timeoutMs: number;
}

export interface UseSentinelState {
  pending: Map<string, PendingSentinelRequest>;
  responses: SentinelResponse[];
  error: Error | null;
}

export interface UseSentinelActions {
  sendRequest: (
    sentinel: string,
    prompt: string,
    context?: ChatMessage[]
  ) => Promise<SentinelResponse>;
  cancelRequest: (requestId: string) => void;
  clearResponses: () => void;
  getSentinel: (id: string) => SentinelInfo | undefined;
}

export type UseSentinelReturn = UseSentinelState & UseSentinelActions;

export interface UseSentinelOptions {
  identity: BayChatIdentity | null;
  /** Request timeout in milliseconds (default: 30000) */
  timeoutMs?: number;
  /** Maximum retry attempts (default: 2) */
  maxRetries?: number;
  /** Delay between retries in milliseconds (default: 1000) */
  retryDelayMs?: number;
}

// =============================================================================
// Known Sentinels Registry
// =============================================================================

/**
 * Registry of known sentinel public keys for signature verification.
 * These are placeholder keys - real sentinel keys will be loaded from gateway.
 */
export const KNOWN_SENTINELS: Record<string, SentinelInfo> = {
  'opus-general': {
    id: 'opus-general',
    name: 'Opus',
    description: 'General-purpose assistant with broad knowledge',
    publicKey: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
    capabilities: ['chat', 'analysis', 'coding', 'writing'],
  },
  'sonnet-fast': {
    id: 'sonnet-fast',
    name: 'Sonnet',
    description: 'Fast responses for quick queries',
    publicKey: 'b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3',
    capabilities: ['chat', 'quick-answers'],
  },
  'haiku-minimal': {
    id: 'haiku-minimal',
    name: 'Haiku',
    description: 'Minimal, concise responses',
    publicKey: 'c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4',
    capabilities: ['chat', 'summaries'],
  },
  'specialist-code': {
    id: 'specialist-code',
    name: 'Code Specialist',
    description: 'Expert in software development',
    publicKey: 'd4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5',
    capabilities: ['coding', 'debugging', 'architecture'],
  },
  'specialist-research': {
    id: 'specialist-research',
    name: 'Research Specialist',
    description: 'Deep research and analysis',
    publicKey: 'e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6',
    capabilities: ['research', 'analysis', 'synthesis'],
  },
};

// =============================================================================
// Crypto Helpers
// =============================================================================

function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

function generateCapsuleId(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

function getSecretKeyBytes(identity: BayChatIdentity): Uint8Array {
  if (!identity.secretKey) {
    throw new Error('Identity does not have signing capability');
  }
  return hexToBytes(identity.secretKey).slice(0, 32);
}

function computeRequestHash(
  request: Omit<SentinelRequest, 'signature' | 'id'>
): string {
  const parts: string[] = [
    request.type,
    request.sender,
    request.timestamp.toString(),
    request.nonce,
    request.sentinel,
    request.prompt,
  ];

  if (request.context && request.context.length > 0) {
    parts.push(JSON.stringify(request.context.map((m) => m.id)));
  }

  const canonical = parts.join('|');
  const hash = sha256(utf8ToBytes(canonical));
  return bytesToHex(hash);
}

function computeResponseHash(
  response: Omit<SentinelResponse, 'signature' | 'id'>
): string {
  const parts: string[] = [
    response.type,
    response.sender,
    response.timestamp.toString(),
    response.nonce,
    response.replyTo,
    response.content,
    response.capsuleId,
    response.capsuleUri,
  ];

  const canonical = parts.join('|');
  const hash = sha256(utf8ToBytes(canonical));
  return bytesToHex(hash);
}

async function signRequest(
  request: Omit<SentinelRequest, 'signature' | 'id'>,
  identity: BayChatIdentity
): Promise<string> {
  const secretKey = getSecretKeyBytes(identity);
  const hash = computeRequestHash(request);
  const hashBytes = hexToBytes(hash);

  const signature = await ed.sign(hashBytes, secretKey);
  return bytesToHex(signature);
}

async function verifyResponseSignature(
  response: SentinelResponse,
  sentinelPublicKey: string
): Promise<{ valid: boolean; reason?: string }> {
  try {
    const { signature, id, ...content } = response;
    const hash = computeResponseHash(content);

    if (id !== hash) {
      return { valid: false, reason: 'id_mismatch' };
    }

    const hashBytes = hexToBytes(hash);
    const signatureBytes = hexToBytes(signature);
    const publicKeyBytes = hexToBytes(sentinelPublicKey);

    const valid = await ed.verify(signatureBytes, hashBytes, publicKeyBytes);

    if (!valid) {
      return { valid: false, reason: 'invalid_signature' };
    }

    return { valid: true };
  } catch (error) {
    return {
      valid: false,
      reason: `verification_error: ${error instanceof Error ? error.message : 'unknown'}`,
    };
  }
}

// =============================================================================
// Mock API (until gateway is deployed)
// =============================================================================

interface MockApiOptions {
  minDelayMs: number;
  maxDelayMs: number;
  failureRate: number;
}

const MOCK_API_OPTIONS: MockApiOptions = {
  minDelayMs: 500,
  maxDelayMs: 2000,
  failureRate: 0.05, // 5% failure rate for testing
};

function generateMockContent(prompt: string, sentinelId: string): string {
  const sentinel = KNOWN_SENTINELS[sentinelId];
  const name = sentinel?.name ?? 'Unknown Sentinel';

  // Generate contextual mock responses based on prompt content
  const lowercasePrompt = prompt.toLowerCase();

  if (lowercasePrompt.includes('hello') || lowercasePrompt.includes('hi')) {
    return `Hello! I'm ${name}, ready to assist you. How can I help today?`;
  }

  if (lowercasePrompt.includes('code') || lowercasePrompt.includes('programming')) {
    return `As ${name}, I can help with coding tasks. Please share more details about what you're working on, and I'll provide guidance.`;
  }

  if (lowercasePrompt.includes('explain')) {
    return `I'd be happy to explain that concept. As ${name}, I'll break it down into clear, understandable parts for you.`;
  }

  if (lowercasePrompt.includes('?')) {
    return `That's a thoughtful question. As ${name}, I'll do my best to provide a comprehensive answer based on my capabilities.`;
  }

  return `This is a mock response from ${name}. The real sentinel gateway will provide actual AI-generated responses. Your prompt was: "${prompt.slice(0, 100)}${prompt.length > 100 ? '...' : ''}"`;
}

async function mockSentinelApi(
  request: SentinelRequest,
  sentinelInfo: SentinelInfo
): Promise<SentinelResponse> {
  // Simulate network delay
  const delay =
    MOCK_API_OPTIONS.minDelayMs +
    Math.random() * (MOCK_API_OPTIONS.maxDelayMs - MOCK_API_OPTIONS.minDelayMs);

  await new Promise((resolve) => setTimeout(resolve, delay));

  // Simulate occasional failures
  if (Math.random() < MOCK_API_OPTIONS.failureRate) {
    throw new Error('Mock API: Simulated network failure');
  }

  const capsuleId = generateCapsuleId();
  const content = generateMockContent(request.prompt, sentinelInfo.id);

  // Create the response (simulating sentinel signing)
  const timestamp = Date.now();
  const nonce = generateNonce();

  const responseContent = {
    type: 'sentinel_response' as const,
    sender: sentinelInfo.publicKey,
    timestamp,
    nonce,
    replyTo: request.id,
    content,
    capsuleId,
    capsuleUri: `capsule://${capsuleId}`,
  };

  const id = computeResponseHash(responseContent);

  // In production, the sentinel would sign this.
  // For mock, we create a placeholder signature (verification will be skipped for mocks)
  const mockSignature = bytesToHex(new Uint8Array(64).fill(0));

  return {
    ...responseContent,
    id,
    signature: mockSignature,
  };
}

// =============================================================================
// Constants
// =============================================================================

/** Mock signature used for development - extracted to avoid recreation */
const MOCK_SIGNATURE = bytesToHex(new Uint8Array(64).fill(0));

// =============================================================================
// Hook
// =============================================================================

export function useSentinel(options: UseSentinelOptions): UseSentinelReturn {
  const {
    identity,
    timeoutMs = 30000,
    maxRetries = 2,
    retryDelayMs = 1000,
  } = options;

  const [pending, setPending] = useState<Map<string, PendingSentinelRequest>>(
    new Map()
  );
  const [responses, setResponses] = useState<SentinelResponse[]>([]);
  const [error, setError] = useState<Error | null>(null);

  // Track active timeouts for cleanup
  const timeoutRefs = useRef<Map<string, NodeJS.Timeout>>(new Map());
  const abortControllers = useRef<Map<string, AbortController>>(new Map());

  // CRITICAL: Cleanup all pending requests on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      // Clear all timeouts
      timeoutRefs.current.forEach((timeout) => clearTimeout(timeout));
      timeoutRefs.current.clear();
      // Abort all in-flight requests
      abortControllers.current.forEach((controller) => controller.abort());
      abortControllers.current.clear();
    };
  }, []);

  const getSentinel = useCallback((id: string): SentinelInfo | undefined => {
    return KNOWN_SENTINELS[id];
  }, []);

  const cleanupRequest = useCallback((requestId: string) => {
    // Clear timeout
    const timeout = timeoutRefs.current.get(requestId);
    if (timeout) {
      clearTimeout(timeout);
      timeoutRefs.current.delete(requestId);
    }

    // Abort any in-flight request
    const controller = abortControllers.current.get(requestId);
    if (controller) {
      controller.abort();
      abortControllers.current.delete(requestId);
    }

    // Remove from pending
    setPending((prev) => {
      const next = new Map(prev);
      next.delete(requestId);
      return next;
    });
  }, []);

  const cancelRequest = useCallback(
    (requestId: string) => {
      cleanupRequest(requestId);
    },
    [cleanupRequest]
  );

  const clearResponses = useCallback(() => {
    setResponses([]);
  }, []);

  const sendRequest = useCallback(
    async (
      sentinel: string,
      prompt: string,
      context?: ChatMessage[]
    ): Promise<SentinelResponse> => {
      setError(null);

      // Require identity for signing
      if (!identity) {
        const err = new Error('No identity available for signing');
        setError(err);
        throw err;
      }

      // Validate sentinel
      const sentinelInfo = KNOWN_SENTINELS[sentinel];
      if (!sentinelInfo) {
        const err = new Error(`Unknown sentinel: ${sentinel}`);
        setError(err);
        throw err;
      }

      // Create and sign the request
      const timestamp = Date.now();
      const nonce = generateNonce();

      const requestContent = {
        type: 'sentinel_request' as const,
        sender: identity.publicKey,
        timestamp,
        nonce,
        sentinel,
        prompt,
        context,
      };

      const id = computeRequestHash(requestContent);
      const signature = await signRequest(requestContent, identity);

      const request: SentinelRequest = {
        ...requestContent,
        id,
        signature,
      };

      // Track as pending
      const pendingRequest: PendingSentinelRequest = {
        request,
        sentAt: Date.now(),
        retryCount: 0,
        timeoutMs,
      };

      setPending((prev) => new Map(prev).set(id, pendingRequest));

      // Create abort controller for this request
      const abortController = new AbortController();
      abortControllers.current.set(id, abortController);

      // Helper: create a timeout promise that rejects after specified ms
      const createTimeoutPromise = (ms: number): Promise<never> => {
        return new Promise((_, reject) => {
          const handle = setTimeout(() => {
            reject(new Error('Request timeout'));
          }, ms);
          timeoutRefs.current.set(id, handle);
        });
      };

      // Helper: sleep for retry delay
      const sleep = (ms: number): Promise<void> =>
        new Promise((resolve) => setTimeout(resolve, ms));

      // Retry loop using async/await (cleaner than nested promises)
      let lastError: Error = new Error('Unknown error');

      for (let retryCount = 0; retryCount <= maxRetries; retryCount++) {
        // Check if aborted before each attempt
        if (abortController.signal.aborted) {
          cleanupRequest(id);
          throw new Error('Request cancelled');
        }

        // Update retry count in pending state
        if (retryCount > 0) {
          setPending((prev) => {
            const next = new Map(prev);
            const current = next.get(id);
            if (current) {
              next.set(id, { ...current, retryCount });
            }
            return next;
          });
        }

        try {
          // Race between API call and timeout
          const response = await Promise.race([
            mockSentinelApi(request, sentinelInfo),
            createTimeoutPromise(timeoutMs),
          ]);

          // Clear timeout since we got a response
          const timeoutHandle = timeoutRefs.current.get(id);
          if (timeoutHandle) {
            clearTimeout(timeoutHandle);
            timeoutRefs.current.delete(id);
          }

          // Verify response signature (skip for mock responses)
          const isMockResponse = response.signature === MOCK_SIGNATURE;

          if (!isMockResponse) {
            const verification = await verifyResponseSignature(
              response,
              sentinelInfo.publicKey
            );

            if (!verification.valid) {
              cleanupRequest(id);
              const error = new Error(`Invalid sentinel response: ${verification.reason}`);
              setError(error);
              throw error;
            }
          }

          // Store the verified response
          setResponses((prev) => [...prev, response]);

          // Clean up and return success
          cleanupRequest(id);
          return response;
        } catch (err) {
          // Clear timeout
          const timeoutHandle = timeoutRefs.current.get(id);
          if (timeoutHandle) {
            clearTimeout(timeoutHandle);
            timeoutRefs.current.delete(id);
          }

          lastError = err instanceof Error ? err : new Error('Unknown error');

          // Check if aborted
          if (abortController.signal.aborted) {
            cleanupRequest(id);
            throw new Error('Request cancelled');
          }

          // If we have retries left, wait and continue loop
          if (retryCount < maxRetries) {
            await sleep(retryDelayMs);
            continue;
          }

          // No more retries, throw the error
          break;
        }
      }

      // All retries exhausted
      cleanupRequest(id);
      const finalError = new Error(
        `Request failed after ${maxRetries + 1} attempts: ${lastError.message}`
      );
      setError(finalError);
      throw finalError;
    },
    [identity, timeoutMs, maxRetries, retryDelayMs, cleanupRequest]
  );

  return {
    pending,
    responses,
    error,
    sendRequest,
    cancelRequest,
    clearResponses,
    getSentinel,
  };
}
