/**
 * React hook for BayChat messages
 *
 * Local implementation that will be replaced with @glia/baychat-react
 * once packages are properly linked.
 */

import { useCallback, useMemo, useState } from 'react';
import * as ed from '@noble/ed25519';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';
import type { BayChatIdentity } from './useIdentity';

// =============================================================================
// Types
// =============================================================================

export type MessageType =
  | 'chat'
  | 'sentinel_request'
  | 'sentinel_response'
  | 'presence'
  | 'typing';

export interface BaseMessage {
  id: string;
  type: MessageType;
  sender: string;
  timestamp: number;
  nonce: string;
  signature: string;
}

export interface ChatMessage extends BaseMessage {
  type: 'chat';
  content: string;
  replyTo?: string;
}

export interface SentinelRequest extends BaseMessage {
  type: 'sentinel_request';
  sentinel: string;
  prompt: string;
  context?: ChatMessage[];
}

export interface SentinelResponse extends BaseMessage {
  type: 'sentinel_response';
  replyTo: string;
  content: string;
  capsuleId: string;
  capsuleUri: string;
}

export type AnyMessage = ChatMessage | SentinelRequest | SentinelResponse | BaseMessage;

// =============================================================================
// Signing Helpers
// =============================================================================

function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

function computeMessageHash(message: Omit<BaseMessage, 'signature' | 'id'>): string {
  const parts: string[] = [
    message.type,
    message.sender,
    message.timestamp.toString(),
    message.nonce,
  ];

  const msg = message as AnyMessage;
  switch (msg.type) {
    case 'chat':
      parts.push((msg as ChatMessage).content);
      if ((msg as ChatMessage).replyTo) parts.push((msg as ChatMessage).replyTo!);
      break;
    case 'sentinel_request':
      parts.push((msg as SentinelRequest).sentinel, (msg as SentinelRequest).prompt);
      break;
    case 'sentinel_response':
      parts.push(
        (msg as SentinelResponse).replyTo,
        (msg as SentinelResponse).content,
        (msg as SentinelResponse).capsuleId,
        (msg as SentinelResponse).capsuleUri
      );
      break;
  }

  const canonical = parts.join('|');
  const hash = sha256(utf8ToBytes(canonical));
  return bytesToHex(hash);
}

function getSecretKeyBytes(identity: BayChatIdentity): Uint8Array {
  if (!identity.secretKey) {
    throw new Error('Identity does not have signing capability');
  }
  return hexToBytes(identity.secretKey).slice(0, 32);
}

async function signMessage(
  message: Omit<BaseMessage, 'signature' | 'id'>,
  identity: BayChatIdentity
): Promise<string> {
  const secretKey = getSecretKeyBytes(identity);
  const hash = computeMessageHash(message);
  const hashBytes = hexToBytes(hash);

  const signature = await ed.sign(hashBytes, secretKey);
  return bytesToHex(signature);
}

async function createSignedMessage<
  T extends Omit<BaseMessage, 'signature' | 'id' | 'timestamp' | 'nonce' | 'sender'>,
>(content: T, identity: BayChatIdentity): Promise<T & BaseMessage> {
  const timestamp = Date.now();
  const nonce = generateNonce();

  const message = {
    ...content,
    sender: identity.publicKey,
    timestamp,
    nonce,
  };

  const id = computeMessageHash(message);
  const signature = await signMessage(message, identity);

  return {
    ...message,
    id,
    signature,
  } as T & BaseMessage;
}

async function verifyMessage(message: BaseMessage): Promise<{ valid: boolean; reason?: string }> {
  try {
    const { signature, id, ...content } = message;
    const hash = computeMessageHash(content);

    if (id !== hash) {
      return { valid: false, reason: 'id_mismatch' };
    }

    const hashBytes = hexToBytes(hash);
    const signatureBytes = hexToBytes(signature);
    const publicKeyBytes = hexToBytes(message.sender);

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
// Hook
// =============================================================================

export interface UseMessagesState {
  messages: AnyMessage[];
  pendingVerification: Set<string>;
  verificationFailed: Set<string>;
}

export interface UseMessagesActions {
  addMessage: (message: AnyMessage) => Promise<void>;
  sendChat: (content: string, replyTo?: string) => Promise<ChatMessage>;
  sendSentinelRequest: (
    sentinel: string,
    prompt: string,
    context?: ChatMessage[]
  ) => Promise<SentinelRequest>;
  clear: () => void;
}

export type UseMessagesReturn = UseMessagesState & UseMessagesActions;

export interface UseMessagesOptions {
  identity: BayChatIdentity | null;
  skipSelfVerification?: boolean;
  maxMessages?: number;
}

export function useMessages(options: UseMessagesOptions): UseMessagesReturn {
  const { identity, skipSelfVerification = true, maxMessages = 1000 } = options;

  const [messages, setMessages] = useState<AnyMessage[]>([]);
  const [pendingVerification, setPendingVerification] = useState<Set<string>>(new Set());
  const [verificationFailed, setVerificationFailed] = useState<Set<string>>(new Set());

  const seenIds = useMemo(() => new Set<string>(), []);

  // IMPORTANT: Track max seenIds size to prevent memory leak in long sessions
  const MAX_SEEN_IDS = maxMessages * 2;

  const addMessage = useCallback(
    async (message: AnyMessage): Promise<void> => {
      if (seenIds.has(message.id)) {
        return;
      }
      seenIds.add(message.id);

      // Prevent seenIds from growing unbounded - trim oldest entries
      // This is a heuristic; in practice messages arrive roughly in order
      if (seenIds.size > MAX_SEEN_IDS) {
        const idsArray = Array.from(seenIds);
        const toRemove = idsArray.slice(0, seenIds.size - maxMessages);
        toRemove.forEach((id) => seenIds.delete(id));
      }

      const isFromSelf = identity && message.sender === identity.publicKey;

      if (!isFromSelf || !skipSelfVerification) {
        setPendingVerification((prev) => new Set(prev).add(message.id));

        const result = await verifyMessage(message);

        setPendingVerification((prev) => {
          const next = new Set(prev);
          next.delete(message.id);
          return next;
        });

        if (!result.valid) {
          setVerificationFailed((prev) => new Set(prev).add(message.id));
          console.warn('Message verification failed:', message.id, result.reason);
          // Also remove from seenIds so it can be retried if needed
          seenIds.delete(message.id);
          return;
        }
      }

      setMessages((prev) => {
        const updated = [...prev, message].sort((a, b) => a.timestamp - b.timestamp);

        if (updated.length > maxMessages) {
          const removed = updated.slice(0, updated.length - maxMessages);
          removed.forEach((m) => seenIds.delete(m.id));
          return updated.slice(-maxMessages);
        }

        return updated;
      });
    },
    [identity, skipSelfVerification, maxMessages, seenIds, MAX_SEEN_IDS]
  );

  const sendChat = useCallback(
    async (content: string, replyTo?: string): Promise<ChatMessage> => {
      if (!identity) {
        throw new Error('No identity for signing');
      }

      const message = await createSignedMessage(
        {
          type: 'chat' as const,
          content,
          replyTo,
        },
        identity
      );

      await addMessage(message);
      return message;
    },
    [identity, addMessage]
  );

  const sendSentinelRequest = useCallback(
    async (
      sentinel: string,
      prompt: string,
      context?: ChatMessage[]
    ): Promise<SentinelRequest> => {
      if (!identity) {
        throw new Error('No identity for signing');
      }

      const message = await createSignedMessage(
        {
          type: 'sentinel_request' as const,
          sentinel,
          prompt,
          context,
        },
        identity
      );

      await addMessage(message);
      return message;
    },
    [identity, addMessage]
  );

  const clear = useCallback(() => {
    setMessages([]);
    setPendingVerification(new Set());
    setVerificationFailed(new Set());
    seenIds.clear();
  }, [seenIds]);

  return {
    messages,
    pendingVerification,
    verificationFailed,
    addMessage,
    sendChat,
    sendSentinelRequest,
    clear,
  };
}
