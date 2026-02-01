'use client';

import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import styled, { keyframes } from 'styled-components';
import { useIdentity } from './hooks/useIdentity';
import { useMessages, type ChatMessage as CoreChatMessage, type SentinelResponse } from './hooks/useMessages';
import { useP2PTransport, type ConnectionState } from './hooks/useP2PTransport';
import { useSentinel, KNOWN_SENTINELS as SENTINEL_REGISTRY, type SentinelInfo } from './hooks/useSentinel';
import { IdentitySetup } from './IdentitySetup';

// =============================================================================
// Animations
// =============================================================================

const pulse = keyframes`
  0%, 100% { opacity: 0.4; }
  50% { opacity: 0.7; }
`;

const typing = keyframes`
  0%, 100% { opacity: 0.3; }
  50% { opacity: 0.8; }
`;

const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
`;

const shimmer = keyframes`
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
`;

// =============================================================================
// Styled Components
// =============================================================================

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: linear-gradient(180deg, #0a0a10 0%, #080812 100%);
  overflow: hidden;
`;

const Header = styled.header`
  padding: 16px 20px;
  border-bottom: 1px solid rgba(212, 168, 75, 0.15);
  background: rgba(0, 0, 0, 0.3);
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const HeaderTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const Title = styled.h1`
  font-family: 'Cormorant Garamond', serif;
  font-size: 18px;
  font-weight: 500;
  color: rgba(212, 168, 75, 0.9);
  letter-spacing: 0.08em;
  margin: 0;
`;

const StatusDot = styled.span<{ $active?: boolean }>`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${({ $active }) =>
    $active ? 'rgba(100, 200, 100, 0.9)' : 'rgba(212, 168, 75, 0.4)'};
  animation: ${({ $active }) => ($active ? pulse : 'none')} 2s ease-in-out infinite;
`;

const HeaderActions = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const ConnectionIndicator = styled.div<{ $state: ConnectionState }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: ${({ $state }) =>
    $state === 'connected'
      ? 'rgba(100, 200, 100, 0.08)'
      : $state === 'connecting'
        ? 'rgba(212, 168, 75, 0.08)'
        : $state === 'error'
          ? 'rgba(200, 100, 100, 0.08)'
          : 'rgba(255, 255, 255, 0.03)'};
  border: 1px solid ${({ $state }) =>
    $state === 'connected'
      ? 'rgba(100, 200, 100, 0.2)'
      : $state === 'connecting'
        ? 'rgba(212, 168, 75, 0.2)'
        : $state === 'error'
          ? 'rgba(200, 100, 100, 0.2)'
          : 'rgba(255, 255, 255, 0.08)'};
  border-radius: 4px;
`;

const ConnectionDot = styled.span<{ $state: ConnectionState }>`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ $state }) =>
    $state === 'connected'
      ? 'rgba(100, 200, 100, 0.9)'
      : $state === 'connecting'
        ? 'rgba(212, 168, 75, 0.7)'
        : $state === 'error'
          ? 'rgba(200, 100, 100, 0.9)'
          : 'rgba(255, 255, 255, 0.3)'};
  animation: ${({ $state }) => ($state === 'connecting' ? pulse : 'none')} 1.2s ease-in-out infinite;
`;

const ConnectionText = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  color: rgba(255, 255, 255, 0.5);
  letter-spacing: 0.02em;
  text-transform: uppercase;
`;

const PeerCount = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: rgba(100, 200, 100, 0.7);
  padding: 2px 6px;
  background: rgba(100, 200, 100, 0.08);
  border-radius: 3px;
`;

const SentinelSelector = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
`;

const SentinelButton = styled.button<{ $active?: boolean; $processing?: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: ${({ $active, $processing }) =>
    $processing
      ? 'linear-gradient(90deg, rgba(100, 150, 200, 0.1) 0%, rgba(100, 150, 200, 0.2) 50%, rgba(100, 150, 200, 0.1) 100%)'
      : $active
        ? 'rgba(100, 150, 200, 0.15)'
        : 'rgba(100, 150, 200, 0.05)'};
  background-size: ${({ $processing }) => ($processing ? '200% 100%' : 'auto')};
  animation: ${({ $processing }) => ($processing ? shimmer : 'none')} 1.5s linear infinite;
  border: 1px solid ${({ $active }) =>
    $active ? 'rgba(100, 150, 200, 0.3)' : 'rgba(100, 150, 200, 0.15)'};
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: rgba(100, 150, 200, 0.12);
    border-color: rgba(100, 150, 200, 0.25);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const SentinelIcon = styled.span`
  font-size: 10px;
  color: rgba(100, 150, 200, 0.8);
`;

const SentinelName = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  color: rgba(100, 150, 200, 0.8);
  letter-spacing: 0.02em;
  text-transform: lowercase;
`;

const IdentityBadge = styled.button`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  background: rgba(212, 168, 75, 0.08);
  border: 1px solid rgba(212, 168, 75, 0.15);
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: rgba(212, 168, 75, 0.12);
    border-color: rgba(212, 168, 75, 0.25);
  }
`;

const IdentitySigil = styled.span<{ $color: string }>`
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ $color }) => $color};
  border-radius: 4px;
  font-size: 12px;
`;

const IdentityFingerprint = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: rgba(212, 168, 75, 0.7);
  letter-spacing: 0.02em;
`;

const MessagesArea = styled.div`
  flex: 1;
  padding: 16px 20px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;

  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: rgba(212, 168, 75, 0.2);
    border-radius: 2px;

    &:hover {
      background: rgba(212, 168, 75, 0.4);
    }
  }
`;

const Message = styled.div<{ $isOwn?: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: ${({ $isOwn }) => ($isOwn ? 'flex-end' : 'flex-start')};
  gap: 4px;
  animation: ${fadeIn} 0.2s ease-out;
`;

const MessageHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const SenderSigil = styled.span<{ $color: string }>`
  width: 14px;
  height: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ $color }) => $color};
  border-radius: 3px;
  font-size: 8px;
`;

const MessageSender = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: rgba(212, 168, 75, 0.6);
  letter-spacing: 0.04em;
`;

const VerifiedBadge = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  color: rgba(100, 200, 100, 0.7);
  padding: 1px 4px;
  background: rgba(100, 200, 100, 0.1);
  border-radius: 3px;
`;

const SentinelBadge = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  color: rgba(100, 150, 200, 0.8);
  padding: 1px 4px;
  background: rgba(100, 150, 200, 0.1);
  border-radius: 3px;
`;

const SentinelSender = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: rgba(100, 150, 200, 0.8);
  letter-spacing: 0.04em;
`;

const MessageBubble = styled.div<{ $isOwn?: boolean; $isSentinel?: boolean }>`
  max-width: 70%;
  padding: 10px 14px;
  background: ${({ $isOwn, $isSentinel }) =>
    $isSentinel
      ? 'rgba(100, 150, 200, 0.1)'
      : $isOwn
        ? 'rgba(212, 168, 75, 0.15)'
        : 'rgba(255, 255, 255, 0.05)'};
  border: 1px solid ${({ $isOwn, $isSentinel }) =>
    $isSentinel
      ? 'rgba(100, 150, 200, 0.2)'
      : $isOwn
        ? 'rgba(212, 168, 75, 0.25)'
        : 'rgba(255, 255, 255, 0.08)'};
  border-radius: 12px;
  border-top-${({ $isOwn }) => ($isOwn ? 'right' : 'left')}-radius: 4px;
`;

const MessageText = styled.p`
  font-family: 'Inter', -apple-system, sans-serif;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.85);
  line-height: 1.5;
  margin: 0;
  white-space: pre-wrap;
`;

const SentinelResponseBubble = styled.div`
  max-width: 70%;
  padding: 10px 14px;
  background: linear-gradient(135deg, rgba(100, 150, 200, 0.08) 0%, rgba(80, 120, 180, 0.12) 100%);
  border: 1px solid rgba(100, 150, 200, 0.25);
  border-radius: 12px;
  border-top-left-radius: 4px;
  position: relative;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(100, 150, 200, 0.3), transparent);
  }
`;

const MessageFooter = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const CapsuleLink = styled.a`
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  color: rgba(100, 150, 200, 0.6);
  text-decoration: none;
  padding: 1px 4px;
  background: rgba(100, 150, 200, 0.08);
  border-radius: 3px;
  transition: all 0.2s ease;
  cursor: pointer;

  &:hover {
    color: rgba(100, 150, 200, 0.9);
    background: rgba(100, 150, 200, 0.15);
  }
`;

const MessageTime = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  color: rgba(212, 168, 75, 0.35);
`;

const TypingIndicator = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  background: rgba(100, 150, 200, 0.08);
  border: 1px solid rgba(100, 150, 200, 0.15);
  border-radius: 12px;
  border-top-left-radius: 4px;
  width: fit-content;
`;

const TypingDots = styled.div`
  display: flex;
  gap: 4px;
`;

const TypingDot = styled.span<{ $delay: number }>`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(100, 150, 200, 0.6);
  animation: ${typing} 1.4s ease-in-out infinite;
  animation-delay: ${({ $delay }) => $delay}ms;
`;

const TypingText = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: rgba(100, 150, 200, 0.5);
`;

const InputArea = styled.div`
  padding: 16px 20px;
  border-top: 1px solid rgba(212, 168, 75, 0.15);
  background: rgba(0, 0, 0, 0.3);
`;

const InputContainer = styled.form`
  display: flex;
  gap: 12px;
`;

const SentinelHint = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  padding: 6px 10px;
  background: rgba(100, 150, 200, 0.05);
  border: 1px solid rgba(100, 150, 200, 0.15);
  border-radius: 6px;
`;

const SentinelHintText = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: rgba(100, 150, 200, 0.6);
`;

const SentinelMention = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: rgba(100, 150, 200, 0.9);
  font-weight: 500;
`;

const SentinelTip = styled.p`
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  color: rgba(100, 150, 200, 0.5);
  margin: 8px 0 0 0;
`;

const TextInput = styled.input`
  flex: 1;
  padding: 12px 16px;
  background: rgba(212, 168, 75, 0.05);
  border: 1px solid rgba(212, 168, 75, 0.15);
  border-radius: 8px;
  font-family: 'Inter', -apple-system, sans-serif;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.9);
  outline: none;
  transition: border-color 0.2s ease;

  &::placeholder {
    color: rgba(212, 168, 75, 0.3);
  }

  &:focus {
    border-color: rgba(212, 168, 75, 0.4);
  }
`;

const SendButton = styled.button`
  padding: 12px 20px;
  background: rgba(212, 168, 75, 0.15);
  border: 1px solid rgba(212, 168, 75, 0.3);
  border-radius: 8px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  font-weight: 500;
  color: rgba(212, 168, 75, 0.9);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: rgba(212, 168, 75, 0.25);
    border-color: rgba(212, 168, 75, 0.5);
  }

  &:active {
    background: rgba(212, 168, 75, 0.3);
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
`;

const ReconnectingBanner = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 8px 12px;
  margin-bottom: 12px;
  background: rgba(212, 168, 75, 0.08);
  border: 1px solid rgba(212, 168, 75, 0.15);
  border-radius: 6px;
`;

const ReconnectingText = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: rgba(212, 168, 75, 0.7);
  letter-spacing: 0.02em;
`;

const ReconnectButton = styled.button`
  padding: 4px 8px;
  background: rgba(212, 168, 75, 0.15);
  border: 1px solid rgba(212, 168, 75, 0.25);
  border-radius: 4px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 9px;
  color: rgba(212, 168, 75, 0.9);
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: rgba(212, 168, 75, 0.25);
  }
`;

const EmptyState = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  height: 100%;
  padding: 40px;
  text-align: center;
`;

const EmptyTitle = styled.h2`
  font-family: 'Cormorant Garamond', serif;
  font-size: 20px;
  font-weight: 500;
  color: rgba(212, 168, 75, 0.6);
  letter-spacing: 0.08em;
  margin: 0;
`;

const EmptyDescription = styled.p`
  font-family: 'Inter', -apple-system, sans-serif;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.4);
  line-height: 1.6;
  max-width: 300px;
  margin: 0;
`;

const LoadingContainer = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
`;

const LoadingText = styled.span`
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  color: rgba(212, 168, 75, 0.5);
  animation: ${pulse} 1.5s ease-in-out infinite;
`;

// =============================================================================
// Constants
// =============================================================================

const SIGIL_UNICODE: Record<string, string> = {
  diamond: '\u25C7',
  eye: '\u25CE',
  wave: '\u223F',
  crown: '\u2655',
  spiral: '\u058D',
  key: '\u26BF',
  star: '\u2606',
  moon: '\u263E',
};

// Known sentinel public keys (would come from config)
const KNOWN_SENTINELS: Record<string, string> = {
  opus: 'sentinel-opus-pubkey-placeholder',
  baia: 'sentinel-baia-pubkey-placeholder',
  alpha: 'sentinel-alpha-pubkey-placeholder',
};

// Map sentinel registry IDs to display names
const SENTINEL_DISPLAY_NAMES: Record<string, string> = {
  'opus-general': 'opus',
  'sonnet-fast': 'sonnet',
  'haiku-minimal': 'haiku',
  'specialist-code': 'code',
  'specialist-research': 'research',
};

// Regex to detect @sentinel mentions
const SENTINEL_MENTION_REGEX = /@(opus|sonnet|haiku|code|research)\b/i;

// =============================================================================
// Helpers
// =============================================================================

function getSigilColor(fingerprint: string): string {
  const hue = parseInt(fingerprint.slice(4, 8), 16) % 360;
  return `hsla(${hue}, 40%, 25%, 0.8)`;
}

function formatFingerprint(fp: string): string {
  return fp.match(/.{1,4}/g)?.slice(0, 2).join('-') ?? fp;
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function shortenPublicKey(key: string): string {
  return `${key.slice(0, 6)}...${key.slice(-4)}`;
}

function isSentinel(sender: string): boolean {
  return Object.values(KNOWN_SENTINELS).includes(sender);
}

function getSenderDisplay(sender: string, knownIdentity?: string): { name: string; sigil: string; isSentinel: boolean } {
  // Check if it's a known sentinel from local config
  const sentinelEntry = Object.entries(KNOWN_SENTINELS).find(([, key]) => key === sender);
  if (sentinelEntry) {
    return { name: sentinelEntry[0], sigil: '\u2606', isSentinel: true };
  }

  // Check if it's from the sentinel registry
  const registrySentinel = Object.values(SENTINEL_REGISTRY).find((s) => s.publicKey === sender);
  if (registrySentinel) {
    return { name: registrySentinel.name.toLowerCase(), sigil: '\u2606', isSentinel: true };
  }

  // Check if it's self
  if (sender === knownIdentity) {
    return { name: 'you', sigil: '', isSentinel: false };
  }

  // Unknown peer
  return { name: shortenPublicKey(sender), sigil: '', isSentinel: false };
}

function shortenCapsuleId(capsuleId: string): string {
  return `${capsuleId.slice(0, 8)}...${capsuleId.slice(-4)}`;
}

function parseSentinelMention(content: string): { sentinel: string; prompt: string } | null {
  const match = content.match(SENTINEL_MENTION_REGEX);
  if (!match) return null;

  const mentionedName = match[1].toLowerCase();
  // Map display name to registry ID
  const sentinelId = Object.entries(SENTINEL_DISPLAY_NAMES).find(
    ([, displayName]) => displayName === mentionedName
  )?.[0];

  if (!sentinelId || !SENTINEL_REGISTRY[sentinelId]) return null;

  // Extract prompt after the mention
  const prompt = content.replace(SENTINEL_MENTION_REGEX, '').trim();
  return { sentinel: sentinelId, prompt };
}

function getDetectedSentinel(content: string): string | null {
  const match = content.match(SENTINEL_MENTION_REGEX);
  return match ? match[1].toLowerCase() : null;
}

// =============================================================================
// Component
// =============================================================================

interface BayChatProps {
  id: string;
}

export function BayChat({ id }: BayChatProps) {
  const {
    identity,
    loading: identityLoading,
    error: identityError,
    showingSeedPhrase,
    create: createIdentity,
    recover: recoverIdentity,
    acknowledgeSeedPhrase,
  } = useIdentity();

  const { messages, sendChat, addMessage } = useMessages({ identity });

  // P2P Transport for decentralized messaging
  const {
    connectionState,
    peers,
    connect,
    joinSpeakeasy,
    leaveSpeakeasy,
    publish,
    onMessage,
    error: transportError,
  } = useP2PTransport({ autoConnect: true, simulateDisconnects: true });

  // Sentinel hook for AI interactions (handles null identity internally)
  const sentinel = useSentinel({ identity });

  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [selectedSentinel, setSelectedSentinel] = useState<string>('opus-general');
  const [sentinelResponses, setSentinelResponses] = useState<SentinelResponse[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Check if sentinel is processing
  const isSentinelProcessing = sentinel.pending.size > 0;
  const activeSentinelName = useMemo(() => {
    if (sentinel.pending.size === 0) return null;
    const pendingRequest = Array.from(sentinel.pending.values())[0];
    const sentinelInfo = SENTINEL_REGISTRY[pendingRequest.request.sentinel];
    return sentinelInfo?.name.toLowerCase() ?? 'sentinel';
  }, [sentinel.pending]);

  // Detect @mention in input
  const detectedSentinel = useMemo(() => getDetectedSentinel(inputValue), [inputValue]);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // Add welcome message when identity is first created
  useEffect(() => {
    if (identity && messages.length === 0) {
      // Simulate a welcome message from the system
      // In production, this would come from the sentinel
      const welcomeMessage: CoreChatMessage = {
        id: 'welcome-' + Date.now(),
        type: 'chat',
        sender: KNOWN_SENTINELS.opus,
        content:
          'Welcome to BayChat. Your messages are cryptographically signed with your Ed25519 identity. Use @opus, @sonnet, @haiku, @code, or @research to invoke AI sentinels.',
        timestamp: Date.now(),
        nonce: 'welcome-nonce',
        signature: 'mock-signature', // Would be real in production
      };
      addMessage(welcomeMessage);
    }
  }, [identity, messages.length, addMessage]);

  // Join the speakeasy when connected
  useEffect(() => {
    if (connectionState === 'connected' && id) {
      joinSpeakeasy(id);
      return () => {
        leaveSpeakeasy(id);
      };
    }
  }, [connectionState, id, joinSpeakeasy, leaveSpeakeasy]);

  // Subscribe to incoming messages from P2P transport
  useEffect(() => {
    if (connectionState !== 'connected') return;

    const unsubscribe = onMessage((transportMessage) => {
      // Only process messages for our speakeasy
      if (transportMessage.speakeasyId !== id) return;

      // Add the message to our message list (it will be verified by useMessages)
      addMessage(transportMessage.message);
    });

    return unsubscribe;
  }, [connectionState, id, onMessage, addMessage]);

  // Handle sentinel request
  const handleSentinelRequest = useCallback(
    async (sentinelId: string, prompt: string) => {
      if (!sentinel) return;
      try {
        setIsTyping(true);
        const response = await sentinel.sendRequest(sentinelId, prompt, []);
        setSentinelResponses((prev) => [...prev, response]);
      } catch (err) {
        console.error('Sentinel request failed:', err);
        // Add error message
        const errorMessage: CoreChatMessage = {
          id: 'error-' + Date.now(),
          type: 'chat',
          sender: KNOWN_SENTINELS.opus,
          content: `Sentinel request failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
          timestamp: Date.now(),
          nonce: 'error-nonce-' + Date.now(),
          signature: 'mock-signature',
        };
        addMessage(errorMessage);
      } finally {
        setIsTyping(false);
      }
    },
    [sentinel, addMessage]
  );

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!inputValue.trim() || !identity || sendingMessage || isSentinelProcessing) return;

      const content = inputValue.trim();
      setInputValue('');
      setSendingMessage(true);

      try {
        // Create and sign the message
        const signedMessage = await sendChat(content);

        // Publish to P2P transport if connected
        if (connectionState === 'connected') {
          try {
            publish(id, signedMessage);
          } catch (err) {
            console.warn('Failed to publish to P2P transport:', err);
            // Message is still saved locally, just not broadcast
          }
        }

        // Check for @sentinel mention
        const mention = parseSentinelMention(content);
        if (mention && mention.prompt) {
          // Handle sentinel request
          await handleSentinelRequest(mention.sentinel, mention.prompt);
        } else if (!mention) {
          // Regular message - show tip about sentinels
          setIsTyping(true);
          setTimeout(async () => {
            setIsTyping(false);

            const response: CoreChatMessage = {
              id: 'response-' + Date.now(),
              type: 'chat',
              sender: KNOWN_SENTINELS.opus,
              content:
                connectionState === 'connected'
                  ? `Message received via P2P transport. ${peers.length} peer${peers.length !== 1 ? 's' : ''} in the network. Use @opus, @sonnet, or @haiku to invoke an AI sentinel.`
                  : 'Message received. Use @opus, @sonnet, or @haiku to invoke an AI sentinel.',
              timestamp: Date.now(),
              nonce: 'response-nonce-' + Date.now(),
              signature: 'mock-sentinel-signature',
            };
            addMessage(response);
          }, 800);
        }
      } finally {
        setSendingMessage(false);
      }
    },
    [inputValue, identity, sendingMessage, isSentinelProcessing, sendChat, addMessage, connectionState, id, publish, peers.length, handleSentinelRequest]
  );

  // Show loading state
  if (identityLoading) {
    return (
      <Container>
        <LoadingContainer>
          <LoadingText>Loading identity...</LoadingText>
        </LoadingContainer>
      </Container>
    );
  }

  // Show identity setup if no identity
  if (!identity || showingSeedPhrase) {
    return (
      <IdentitySetup
        onCreate={createIdentity}
        onRecover={recoverIdentity}
        onConfirm={acknowledgeSeedPhrase}
        loading={identityLoading}
        error={identityError}
      />
    );
  }

  return (
    <Container>
      <Header>
        <HeaderTitle>
          <StatusDot $active={connectionState === 'connected'} />
          <Title>BayChat</Title>
        </HeaderTitle>
        <HeaderActions>
          <SentinelSelector>
            {Object.entries(SENTINEL_REGISTRY).slice(0, 3).map(([sentinelId, info]) => (
              <SentinelButton
                key={sentinelId}
                $active={selectedSentinel === sentinelId}
                $processing={isSentinelProcessing && activeSentinelName === info.name.toLowerCase()}
                onClick={() => setSelectedSentinel(sentinelId)}
                disabled={isSentinelProcessing}
                title={info.description}
              >
                <SentinelIcon>{'\u2606'}</SentinelIcon>
                <SentinelName>{info.name.toLowerCase()}</SentinelName>
              </SentinelButton>
            ))}
          </SentinelSelector>
          <ConnectionIndicator $state={connectionState}>
            <ConnectionDot $state={connectionState} />
            <ConnectionText>
              {connectionState === 'connected'
                ? 'connected'
                : connectionState === 'connecting'
                  ? 'connecting'
                  : connectionState === 'error'
                    ? 'error'
                    : 'offline'}
            </ConnectionText>
            {connectionState === 'connected' && peers.length > 0 && (
              <PeerCount>{peers.length} peer{peers.length !== 1 ? 's' : ''}</PeerCount>
            )}
          </ConnectionIndicator>
          <IdentityBadge>
            <IdentitySigil $color={getSigilColor(identity.fingerprint)}>
              {SIGIL_UNICODE[identity.sigil] || '\u2606'}
            </IdentitySigil>
            <IdentityFingerprint>{formatFingerprint(identity.fingerprint)}</IdentityFingerprint>
          </IdentityBadge>
        </HeaderActions>
      </Header>

      <MessagesArea>
        {messages.length === 0 && sentinelResponses.length === 0 ? (
          <EmptyState>
            <EmptyTitle>Start a Conversation</EmptyTitle>
            <EmptyDescription>
              Send signed messages to the network. Your identity:{' '}
              {formatFingerprint(identity.fingerprint)}
            </EmptyDescription>
            <SentinelTip>
              Tip: Use @opus, @sonnet, or @haiku to invoke AI sentinels
            </SentinelTip>
          </EmptyState>
        ) : (
          <>
            {/* Render chat messages */}
            {messages
              .filter((m): m is CoreChatMessage => m.type === 'chat')
              .map((message) => {
                const isOwn = message.sender === identity.publicKey;
                const display = getSenderDisplay(message.sender, identity.publicKey);

                return (
                  <Message key={message.id} $isOwn={isOwn}>
                    <MessageHeader>
                      {!isOwn && display.sigil && (
                        <SenderSigil $color="rgba(100, 150, 200, 0.3)">
                          {display.sigil}
                        </SenderSigil>
                      )}
                      {display.isSentinel ? (
                        <SentinelSender>{display.name}</SentinelSender>
                      ) : (
                        <MessageSender>{display.name}</MessageSender>
                      )}
                      {!isOwn && display.isSentinel && <SentinelBadge>sentinel</SentinelBadge>}
                      {!isOwn && !display.isSentinel && <VerifiedBadge>signed</VerifiedBadge>}
                    </MessageHeader>
                    <MessageBubble $isOwn={isOwn} $isSentinel={display.isSentinel}>
                      <MessageText>{message.content}</MessageText>
                    </MessageBubble>
                    <MessageTime>{formatTime(message.timestamp)}</MessageTime>
                  </Message>
                );
              })}
            {/* Render sentinel responses */}
            {sentinelResponses.map((response) => {
              const sentinelInfo = Object.values(SENTINEL_REGISTRY).find(
                (s) => s.publicKey === response.sender
              );
              const sentinelName = sentinelInfo?.name.toLowerCase() ?? 'sentinel';

              return (
                <Message key={response.id}>
                  <MessageHeader>
                    <SenderSigil $color="rgba(100, 150, 200, 0.3)">{'\u2606'}</SenderSigil>
                    <SentinelSender>{sentinelName}</SentinelSender>
                    <SentinelBadge>sentinel</SentinelBadge>
                  </MessageHeader>
                  <SentinelResponseBubble>
                    <MessageText>{response.content}</MessageText>
                  </SentinelResponseBubble>
                  <MessageFooter>
                    <MessageTime>{formatTime(response.timestamp)}</MessageTime>
                    <CapsuleLink
                      href={response.capsuleUri}
                      title={`Capsule ID: ${response.capsuleId}`}
                      onClick={(e) => {
                        e.preventDefault();
                        navigator.clipboard.writeText(response.capsuleId);
                      }}
                    >
                      {shortenCapsuleId(response.capsuleId)}
                    </CapsuleLink>
                  </MessageFooter>
                </Message>
              );
            })}
            {(isTyping || isSentinelProcessing) && (
              <Message>
                <MessageHeader>
                  <SenderSigil $color="rgba(100, 150, 200, 0.3)">{'\u2606'}</SenderSigil>
                  <SentinelSender>{activeSentinelName ?? 'opus'}</SentinelSender>
                </MessageHeader>
                <TypingIndicator>
                  <TypingDots>
                    <TypingDot $delay={0} />
                    <TypingDot $delay={200} />
                    <TypingDot $delay={400} />
                  </TypingDots>
                  <TypingText>thinking</TypingText>
                </TypingIndicator>
              </Message>
            )}
            <div ref={messagesEndRef} />
          </>
        )}
      </MessagesArea>

      <InputArea>
        {(connectionState === 'disconnected' || connectionState === 'error') && (
          <ReconnectingBanner>
            <ConnectionDot $state={connectionState} />
            <ReconnectingText>
              {connectionState === 'error'
                ? 'Connection error. Attempting to reconnect...'
                : 'Disconnected from P2P network'}
            </ReconnectingText>
            <ReconnectButton onClick={() => connect()}>Reconnect</ReconnectButton>
          </ReconnectingBanner>
        )}
        {connectionState === 'connecting' && (
          <ReconnectingBanner>
            <ConnectionDot $state={connectionState} />
            <ReconnectingText>Connecting to P2P network...</ReconnectingText>
          </ReconnectingBanner>
        )}
        {detectedSentinel && (
          <SentinelHint>
            <SentinelIcon>{'\u2606'}</SentinelIcon>
            <SentinelHintText>
              Invoking sentinel: <SentinelMention>@{detectedSentinel}</SentinelMention>
            </SentinelHintText>
          </SentinelHint>
        )}
        <InputContainer onSubmit={handleSubmit}>
          <TextInput
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={
              detectedSentinel
                ? `Ask @${detectedSentinel}...`
                : connectionState === 'connected'
                  ? 'Type a message or @mention a sentinel...'
                  : 'Type a message or @mention a sentinel (offline)...'
            }
            autoComplete="off"
            spellCheck={false}
            disabled={sendingMessage || isSentinelProcessing}
          />
          <SendButton type="submit" disabled={!inputValue.trim() || sendingMessage || isSentinelProcessing}>
            {sendingMessage || isSentinelProcessing ? '...' : 'Send'}
          </SendButton>
        </InputContainer>
      </InputArea>
    </Container>
  );
}

export default BayChat;
