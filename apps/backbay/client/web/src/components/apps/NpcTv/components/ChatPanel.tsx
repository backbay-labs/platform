'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import styled, { keyframes } from 'styled-components';
import { useChat } from '../hooks/useChat';
import type { ChannelSource } from '../api/types';

// ---------------------------------------------------------------------------
// Display message type (unified for real + mock rendering)
// ---------------------------------------------------------------------------

interface DisplayMessage {
  id: string;
  username: string;
  color: string;
  text: string;
  timestamp: number;
}

// ---------------------------------------------------------------------------
// Mock chat data (fallback for non-external channels)
// ---------------------------------------------------------------------------

const CHAT_COLORS = [
  '#FFD700', // gold
  '#00CED1', // dark cyan
  '#FF69B4', // hot pink
  '#9B59B6', // amethyst
  '#1ABC9C', // turquoise
  '#E74C3C', // alizarin
  '#3498DB', // peter river
  '#F39C12', // orange
  '#2ECC71', // emerald
  '#E91E63', // pink
];

const MOCK_USERNAMES = [
  'turbo_hacker',
  'code_wizard',
  'pixel_pusher',
  'async_await',
  'null_pointer',
  'stack_overflow',
  'kernel_panic',
  'sudo_user',
  'git_gud',
  'bug_hunter',
  'byte_me',
  'compile_time',
  'runtime_error',
  'seg_fault',
  'memory_leak',
];

const MOCK_MESSAGES = [
  'GO OPUS GO',
  'nice commit',
  'first',
  'lol it broke again',
  'ship it',
  'LGTM',
  'revert revert revert',
  'works on my machine',
  'have you tried turning it off and on again?',
  'merge conflict speedrun',
  'who broke prod?',
  'F in chat',
  'KEKW',
  'based',
  'actual god gamer',
  'clean code',
  'spaghetti code vibes',
  'this is fine',
  'monkaS',
  'PogChamp',
  'Jebaited',
  'debug time',
];

function getColorForUsername(username: string): string {
  let hash = 0;
  for (let i = 0; i < username.length; i++) {
    hash = username.charCodeAt(i) + ((hash << 5) - hash);
  }
  return CHAT_COLORS[Math.abs(hash) % CHAT_COLORS.length];
}

function generateMockMessage(): DisplayMessage {
  const username = MOCK_USERNAMES[Math.floor(Math.random() * MOCK_USERNAMES.length)];
  const text = MOCK_MESSAGES[Math.floor(Math.random() * MOCK_MESSAGES.length)];
  return {
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    username,
    color: getColorForUsername(username),
    text,
    timestamp: Date.now(),
  };
}

function generateInitialMessages(count: number): DisplayMessage[] {
  const messages: DisplayMessage[] = [];
  const now = Date.now();
  for (let i = 0; i < count; i++) {
    const msg = generateMockMessage();
    msg.id = `init-${i}`;
    msg.timestamp = now - (count - i) * 3000;
    messages.push(msg);
  }
  return messages;
}

// ---------------------------------------------------------------------------
// Animations
// ---------------------------------------------------------------------------

const slideIn = keyframes`
  from {
    opacity: 0;
    transform: translateX(8px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
`;

const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

// ---------------------------------------------------------------------------
// Styled components
// ---------------------------------------------------------------------------

const Container = styled.aside<{ $isOpen: boolean }>`
  display: flex;
  flex-direction: column;
  width: ${({ $isOpen }) => ($isOpen ? '180px' : '0')};
  min-width: ${({ $isOpen }) => ($isOpen ? '180px' : '0')};
  height: 100%;
  background: ${({ theme }) => theme.colors.bgBase};
  border-right: ${({ $isOpen, theme }) =>
    $isOpen ? `1px solid ${theme.colors.borderSubtle}` : 'none'};
  overflow: hidden;
  transition: width 0.2s ease, min-width 0.2s ease;
  position: relative;
`;

const ToggleButton = styled.button<{ $isOpen: boolean }>`
  position: absolute;
  right: -24px;
  top: 50%;
  transform: translateY(-50%);
  width: 24px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-left: none;
  border-radius: 0 4px 4px 0;
  cursor: pointer;
  color: ${({ theme }) => theme.colors.textDim};
  font-size: 10px;
  transition: all 0.15s ease;
  z-index: 10;

  &:hover {
    background: ${({ theme }) => theme.colors.bgSurface};
    color: ${({ theme }) => theme.colors.gold};
  }

  &::after {
    content: '${({ $isOpen }) => ($isOpen ? '<' : '>')}';
  }
`;

const Header = styled.div`
  padding: 8px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const HeaderTitle = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textDim};
  text-transform: uppercase;
  letter-spacing: 0.15em;
`;

const ViewerBadge = styled.span`
  display: flex;
  align-items: center;
  gap: 3px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ConnectionBadge = styled.span<{ $connected: boolean }>`
  display: flex;
  align-items: center;
  gap: 3px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  color: ${({ $connected, theme }) =>
    $connected ? '#4ade80' : theme.colors.textMuted};

  &::before {
    content: '';
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: ${({ $connected }) => ($connected ? '#4ade80' : '#666')};
  }
`;

const MessageList = styled.div`
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 8px 0;

  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-track {
    background: ${({ theme }) => theme.colors.bgVoid};
  }

  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
    border-radius: 2px;
  }
`;

const MessageItem = styled.div`
  padding: 4px 10px;
  line-height: 1.4;
  animation: ${slideIn} 0.2s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const Username = styled.span<{ $color: string }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ $color }) => $color};
  margin-right: 4px;

  &::after {
    content: ':';
    color: ${({ theme }) => theme.colors.textMuted};
  }
`;

const MessageText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textBase};
  word-break: break-word;
`;

const Timestamp = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-left: 4px;
  opacity: 0;
  transition: opacity 0.15s ease;

  ${MessageItem}:hover & {
    opacity: 1;
  }
`;

const InputArea = styled.div`
  padding: 8px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  gap: 4px;
`;

const ChatInput = styled.input`
  flex: 1;
  padding: 6px 8px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 3px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textBase};

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
    background: ${({ theme }) => theme.colors.bgBase};
  }
`;

const SendButton = styled.button`
  padding: 6px 10px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 3px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover:not(:disabled) {
    background: ${({ theme }) => theme.colors.gold};
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.bgVoid};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const ChannelBanner = styled.div`
  padding: 6px 10px;
  background: linear-gradient(
    90deg,
    ${({ theme }) => theme.colors.goldGlow} 0%,
    transparent 100%
  );
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textDim};
  animation: ${fadeIn} 0.3s ease;

  span {
    color: ${({ theme }) => theme.colors.gold};
    font-weight: ${({ theme }) => theme.fontWeights.semibold};
  }
`;

const NewMessagesIndicator = styled.button`
  position: absolute;
  bottom: 60px;
  left: 50%;
  transform: translateX(-50%);
  padding: 6px 12px;
  background: ${({ theme }) => theme.colors.gold};
  border: none;
  border-radius: 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.bgVoid};
  cursor: pointer;
  z-index: 5;
  animation: ${slideIn} 0.2s ease;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
  transition: transform 0.15s ease;

  &:hover {
    transform: translateX(-50%) scale(1.05);
  }

  &::before {
    content: '↓ ';
  }
`;

const MessageListWrapper = styled.div`
  flex: 1;
  position: relative;
  overflow: hidden;
`;

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface ChatPanelProps {
  isOpen: boolean;
  onToggle: () => void;
  agentName: string;
  /** The currently selected channel ID (null = no channel) */
  channelId: string | null;
  /** The channel source type for routing chat to the correct backend */
  channelSource: ChannelSource;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function ChatPanel({
  isOpen,
  onToggle,
  agentName,
  channelId,
  channelSource,
}: ChatPanelProps) {
  // -------------------------------------------------------------------------
  // Real chat hook (active for external channels, no-op for others)
  // -------------------------------------------------------------------------
  const {
    messages: realMessages,
    isConnected,
    sendMessage,
    isSupported,
  } = useChat(channelId, channelSource);

  // -------------------------------------------------------------------------
  // Mock messages (fallback for non-external channels)
  // -------------------------------------------------------------------------
  const [mockMessages, setMockMessages] = useState<DisplayMessage[]>(() =>
    generateInitialMessages(12)
  );

  // -------------------------------------------------------------------------
  // Local state
  // -------------------------------------------------------------------------
  const [inputValue, setInputValue] = useState('');
  const [isNearBottom, setIsNearBottom] = useState(true);
  const [hasNewMessages, setHasNewMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const messageListRef = useRef<HTMLDivElement>(null);

  // -------------------------------------------------------------------------
  // Unified display messages from either source
  // -------------------------------------------------------------------------
  const displayMessages: DisplayMessage[] = useMemo(() => {
    if (isSupported) {
      return realMessages.map((msg) => ({
        id: msg.id,
        username: msg.author,
        color: getColorForUsername(msg.author),
        text: msg.content,
        timestamp: new Date(msg.createdAt).getTime(),
      }));
    }
    return mockMessages;
  }, [isSupported, realMessages, mockMessages]);

  const prevMessageCountRef = useRef(displayMessages.length);

  // -------------------------------------------------------------------------
  // Scroll helpers
  // -------------------------------------------------------------------------
  const checkIfNearBottom = useCallback(() => {
    if (!messageListRef.current) return true;
    const { scrollTop, scrollHeight, clientHeight } = messageListRef.current;
    return scrollHeight - scrollTop - clientHeight < 100;
  }, []);

  const handleScroll = useCallback(() => {
    const nearBottom = checkIfNearBottom();
    setIsNearBottom(nearBottom);
    if (nearBottom) {
      setHasNewMessages(false);
    }
  }, [checkIfNearBottom]);

  const scrollToBottom = useCallback(() => {
    if (messageListRef.current) {
      messageListRef.current.scrollTo({
        top: messageListRef.current.scrollHeight,
        behavior: 'smooth',
      });
      setHasNewMessages(false);
    }
  }, []);

  // Auto-scroll to bottom on new messages (only if near bottom)
  useEffect(() => {
    if (displayMessages.length > prevMessageCountRef.current) {
      if (isNearBottom) {
        if (messageListRef.current) {
          messageListRef.current.scrollTop = messageListRef.current.scrollHeight;
        }
      } else {
        setHasNewMessages(true);
      }
    }
    prevMessageCountRef.current = displayMessages.length;
  }, [displayMessages.length, isNearBottom]);

  // -------------------------------------------------------------------------
  // Mock message generation (only for non-external channels)
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!isOpen || isSupported) return;

    const interval = setInterval(() => {
      if (Math.random() > 0.4) {
        setMockMessages((prev) => [...prev.slice(-100), generateMockMessage()]);
      }
    }, 1500 + Math.random() * 2000);

    return () => clearInterval(interval);
  }, [isOpen, isSupported]);

  // Reset mock messages when switching to a different non-external channel
  useEffect(() => {
    if (!isSupported) {
      setMockMessages(generateInitialMessages(12));
    }
    setInputValue('');
  }, [channelId, isSupported]);

  // -------------------------------------------------------------------------
  // Send handler
  // -------------------------------------------------------------------------
  const handleSend = useCallback(async () => {
    const trimmed = inputValue.trim();
    if (!trimmed || !isSupported || isSending) return;

    setIsSending(true);
    try {
      await sendMessage(trimmed);
      setInputValue('');
    } catch {
      // useChat logs the error internally
    } finally {
      setIsSending(false);
    }
  }, [inputValue, isSupported, isSending, sendMessage]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------
  const formatTime = (timestamp: number): string => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  };

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  return (
    <Container $isOpen={isOpen}>
      <ToggleButton $isOpen={isOpen} onClick={onToggle} title={isOpen ? 'Hide chat' : 'Show chat'} />

      {isOpen && (
        <>
          <Header>
            <HeaderTitle>Stream Chat</HeaderTitle>
            {isSupported ? (
              <ConnectionBadge $connected={isConnected}>
                {isConnected ? 'Live' : 'Connecting\u2026'}
              </ConnectionBadge>
            ) : (
              <ViewerBadge>
                <span style={{ fontSize: '8px' }}>&#x1F441;</span>
                {displayMessages.length > 50 ? '50+' : displayMessages.length}
              </ViewerBadge>
            )}
          </Header>

          {agentName && (
            <ChannelBanner>
              watching <span>{agentName}</span>
            </ChannelBanner>
          )}

          <MessageListWrapper>
            <MessageList ref={messageListRef} onScroll={handleScroll}>
              {displayMessages.map((msg) => (
                <MessageItem key={msg.id}>
                  <Username $color={msg.color}>{msg.username}</Username>
                  <MessageText>{msg.text}</MessageText>
                  <Timestamp>{formatTime(msg.timestamp)}</Timestamp>
                </MessageItem>
              ))}
            </MessageList>
            {hasNewMessages && (
              <NewMessagesIndicator onClick={scrollToBottom}>
                New messages
              </NewMessagesIndicator>
            )}
          </MessageListWrapper>

          <InputArea>
            <ChatInput
              type="text"
              placeholder={isSupported ? 'Send a message\u2026' : 'Chat disabled'}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={!isSupported || isSending}
              aria-label="Chat message input"
            />
            <SendButton
              onClick={handleSend}
              disabled={!isSupported || isSending || !inputValue.trim()}
              aria-label="Send chat message"
            >
              {isSending ? '\u2026' : 'Send'}
            </SendButton>
          </InputArea>
        </>
      )}
    </Container>
  );
}
