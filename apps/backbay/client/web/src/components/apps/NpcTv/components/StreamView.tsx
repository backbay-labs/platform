'use client';

import { useRef, useEffect } from 'react';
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

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  overflow: hidden;
  position: relative;

  /* CRT screen effect */
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: repeating-linear-gradient(
      0deg,
      transparent,
      transparent 2px,
      rgba(0, 0, 0, 0.1) 2px,
      rgba(0, 0, 0, 0.1) 4px
    );
    pointer-events: none;
    z-index: 10;
    animation: ${scanlineMove} 0.1s linear infinite;
  }

  /* Subtle vignette */
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(
      ellipse at center,
      transparent 60%,
      rgba(0, 0, 0, 0.4) 100%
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

  &::before {
    content: '';
    width: 6px;
    height: 6px;
    background: ${({ theme }) => theme.colors.gold};
    border-radius: 50%;
    box-shadow: 0 0 8px ${({ theme }) => theme.colors.gold};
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
  command: css`color: #d4a84b;`,      // gold
  output: css`color: #888888;`,        // dim
  success: css`color: #4ade80;`,       // green
  error: css`color: #f87171;`,         // red
  info: css`color: #60a5fa;`,          // blue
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
  opacity: 0.3;
  filter: grayscale(1);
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
