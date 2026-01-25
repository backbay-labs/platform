'use client';

import { useRef, useEffect, useState } from 'react';
import styled, { keyframes, css } from 'styled-components';
import type { Stream, StreamEvent } from '../types';

// Scanline animation for CRT effect
const scanlineMove = keyframes`
  0% { transform: translateY(0); }
  100% { transform: translateY(4px); }
`;

const flicker = keyframes`
  0%, 100% { opacity: 0.97; }
  50% { opacity: 1; }
`;

const screenGlow = keyframes`
  0%, 100% {
    box-shadow:
      inset 0 0 60px rgba(0, 255, 100, 0.03),
      0 0 20px rgba(0, 255, 100, 0.05);
  }
  50% {
    box-shadow:
      inset 0 0 80px rgba(0, 255, 100, 0.04),
      0 0 30px rgba(0, 255, 100, 0.07);
  }
`;

const staticNoise = keyframes`
  0%, 100% { background-position: 0% 0%; }
  10% { background-position: -5% -10%; }
  20% { background-position: -15% 5%; }
  30% { background-position: 7% -25%; }
  40% { background-position: -5% 25%; }
  50% { background-position: -15% 10%; }
  60% { background-position: 15% 0%; }
  70% { background-position: 0% 15%; }
  80% { background-position: 3% 35%; }
  90% { background-position: -10% 10%; }
`;

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  overflow: hidden;
  position: relative;
  animation: ${screenGlow} 4s ease-in-out infinite;

  /* CRT screen effect - scanlines */
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background:
      /* Primary scanlines */
      repeating-linear-gradient(
        0deg,
        transparent,
        transparent 1px,
        rgba(0, 0, 0, 0.15) 1px,
        rgba(0, 0, 0, 0.15) 2px
      ),
      /* Subtle RGB subpixel effect */
      repeating-linear-gradient(
        90deg,
        rgba(255, 0, 0, 0.02),
        rgba(0, 255, 0, 0.02) 1px,
        rgba(0, 0, 255, 0.02) 2px,
        transparent 3px
      );
    pointer-events: none;
    z-index: 10;
    animation: ${scanlineMove} 0.08s linear infinite;
  }

  /* Vignette + CRT edge darkening */
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(
      ellipse at center,
      transparent 50%,
      rgba(0, 0, 0, 0.25) 80%,
      rgba(0, 0, 0, 0.5) 100%
    );
    pointer-events: none;
    z-index: 11;
  }
`;

const TaskHeader = styled.div`
  padding: 10px 14px;
  background: linear-gradient(
    90deg,
    ${({ theme }) => theme.colors.bgRaised} 0%,
    ${({ theme }) => theme.colors.bgBase} 100%
  );
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderMid};
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

const AgentBadge = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.gold};
  text-transform: uppercase;
  letter-spacing: 0.08em;
  text-shadow: 0 0 10px ${({ theme }) => theme.colors.gold}, 0 0 3px ${({ theme }) => theme.colors.gold};

  &::before {
    content: '';
    width: 6px;
    height: 6px;
    background: ${({ theme }) => theme.colors.gold};
    border-radius: 50%;
    box-shadow:
      0 0 8px ${({ theme }) => theme.colors.gold},
      0 0 16px ${({ theme }) => theme.colors.gold},
      0 0 24px ${({ theme }) => theme.colors.goldGlow};
  }
`;

const TaskDescription = styled.div`
  flex: 1;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
`;

const ProgressContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 80px;
`;

const ProgressBar = styled.div`
  flex: 1;
  height: 4px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: 2px;
  overflow: hidden;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const ProgressFill = styled.div<{ $percent: number }>`
  width: ${({ $percent }) => $percent}%;
  height: 100%;
  background: linear-gradient(
    90deg,
    ${({ theme }) => theme.colors.goldDim} 0%,
    ${({ theme }) => theme.colors.gold} 100%
  );
  border-radius: 2px;
  transition: width 0.3s ease;
  box-shadow: 0 0 6px ${({ theme }) => theme.colors.goldGlow};
`;

const ProgressLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  min-width: 32px;
  text-align: right;
`;

const EventList = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  animation: ${flicker} 4s ease-in-out infinite;

  /* Custom scrollbar */
  &::-webkit-scrollbar {
    width: 6px;
  }

  &::-webkit-scrollbar-track {
    background: ${({ theme }) => theme.colors.bgVoid};
  }

  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
    border-radius: 3px;

    &:hover {
      background: ${({ theme }) => theme.colors.borderSubtle};
    }
  }
`;

const eventTypeColors = {
  command: css`
    color: #d4a84b;
    text-shadow: 0 0 8px rgba(212, 168, 75, 0.5), 0 0 2px rgba(212, 168, 75, 0.8);
  `,
  output: css`
    color: #a0a0a0;
    text-shadow: 0 0 4px rgba(160, 160, 160, 0.3);
  `,
  success: css`
    color: #4ade80;
    text-shadow: 0 0 10px rgba(74, 222, 128, 0.6), 0 0 2px rgba(74, 222, 128, 0.9);
  `,
  error: css`
    color: #f87171;
    text-shadow: 0 0 10px rgba(248, 113, 113, 0.6), 0 0 2px rgba(248, 113, 113, 0.9);
  `,
  info: css`
    color: #60a5fa;
    text-shadow: 0 0 8px rgba(96, 165, 250, 0.5), 0 0 2px rgba(96, 165, 250, 0.8);
  `,
};

const EventRow = styled.div<{ $type: StreamEvent['type'] }>`
  display: flex;
  gap: 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  line-height: 1.6;
  ${({ $type }) => eventTypeColors[$type]}

  ${({ $type }) => $type === 'command' && css`
    &::before {
      content: '>';
      color: #d4a84b;
      font-weight: bold;
    }
  `}

  ${({ $type }) => $type === 'error' && css`
    &::before {
      content: '!';
      color: #f87171;
      font-weight: bold;
    }
  `}

  ${({ $type }) => $type === 'success' && css`
    &::before {
      content: '+';
      color: #4ade80;
      font-weight: bold;
    }
  `}
`;

const Timestamp = styled.span`
  color: ${({ theme }) => theme.colors.textMuted};
  flex-shrink: 0;
  min-width: 70px;
`;

const EventContent = styled.span`
  flex: 1;
  white-space: pre-wrap;
  word-break: break-word;
`;

const EmptyState = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: ${({ theme }) => theme.colors.textMuted};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

const EmptyIcon = styled.div`
  font-size: 40px;
  opacity: 0.4;
  filter: drop-shadow(0 0 10px rgba(0, 255, 100, 0.3));
`;

const CursorBlink = keyframes`
  0%, 50% { opacity: 1; }
  51%, 100% { opacity: 0; }
`;

const Cursor = styled.span`
  display: inline-block;
  width: 8px;
  height: 14px;
  background: ${({ theme }) => theme.colors.gold};
  margin-left: 2px;
  vertical-align: text-bottom;
  animation: ${CursorBlink} 1s step-end infinite;
  box-shadow:
    0 0 8px ${({ theme }) => theme.colors.gold},
    0 0 16px ${({ theme }) => theme.colors.goldGlow};
`;

const staticFadeOut = keyframes`
  0% { opacity: 1; }
  100% { opacity: 0; }
`;

const StaticOverlay = styled.div<{ $active: boolean }>`
  position: absolute;
  inset: 0;
  z-index: 20;
  pointer-events: none;
  opacity: ${({ $active }) => ($active ? 1 : 0)};
  animation: ${({ $active }) => ($active ? css`${staticFadeOut} 300ms ease-out forwards` : 'none')};
  background:
    /* Static noise pattern */
    repeating-conic-gradient(
      from 0deg at 50% 50%,
      rgba(255, 255, 255, 0.03) 0deg 90deg,
      rgba(0, 0, 0, 0.03) 90deg 180deg
    ),
    /* Random dots effect */
    radial-gradient(circle at 20% 30%, rgba(255, 255, 255, 0.1) 1px, transparent 1px),
    radial-gradient(circle at 80% 70%, rgba(255, 255, 255, 0.08) 1px, transparent 1px),
    radial-gradient(circle at 50% 50%, rgba(0, 0, 0, 0.2) 1px, transparent 1px);
  background-size: 4px 4px, 8px 8px, 12px 12px, 6px 6px;
  animation: ${staticNoise} 0.15s steps(5) infinite;
  mix-blend-mode: overlay;

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(
      180deg,
      rgba(255, 255, 255, 0.1) 0%,
      transparent 10%,
      transparent 90%,
      rgba(0, 0, 0, 0.2) 100%
    );
  }
`;

function formatTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

interface StreamViewProps {
  stream: Stream | null;
  agentName: string;
}

export function StreamView({ stream, agentName }: StreamViewProps) {
  const eventListRef = useRef<HTMLDivElement>(null);
  const [showStatic, setShowStatic] = useState(false);
  const prevAgentRef = useRef<string | null>(null);

  // Channel change static effect
  useEffect(() => {
    if (prevAgentRef.current !== null && prevAgentRef.current !== agentName) {
      setShowStatic(true);
      const timer = setTimeout(() => setShowStatic(false), 300);
      return () => clearTimeout(timer);
    }
    prevAgentRef.current = agentName;
  }, [agentName]);

  // Auto-scroll to bottom when new events arrive
  useEffect(() => {
    if (eventListRef.current && stream?.events.length) {
      eventListRef.current.scrollTop = eventListRef.current.scrollHeight;
    }
  }, [stream?.events.length]);

  if (!stream) {
    return (
      <Container>
        <EmptyState>
          <EmptyIcon>&#9655;</EmptyIcon>
          Select a channel to view
        </EmptyState>
      </Container>
    );
  }

  const hasProgress = stream.progress !== undefined && stream.progress >= 0;

  return (
    <Container>
      <StaticOverlay $active={showStatic} />
      <TaskHeader>
        <AgentBadge>{agentName}</AgentBadge>
        {stream.taskDescription && (
          <TaskDescription>{stream.taskDescription}</TaskDescription>
        )}
        {hasProgress && (
          <ProgressContainer>
            <ProgressBar>
              <ProgressFill $percent={stream.progress!} />
            </ProgressBar>
            <ProgressLabel>{Math.round(stream.progress!)}%</ProgressLabel>
          </ProgressContainer>
        )}
      </TaskHeader>

      <EventList ref={eventListRef}>
        {stream.events.length === 0 ? (
          <EventRow $type="info">
            <EventContent>
              Waiting for activity<Cursor />
            </EventContent>
          </EventRow>
        ) : (
          stream.events.map((event) => (
            <EventRow key={event.id} $type={event.type}>
              <Timestamp>{formatTimestamp(event.timestamp)}</Timestamp>
              <EventContent>{event.content}</EventContent>
            </EventRow>
          ))
        )}
      </EventList>
    </Container>
  );
}
