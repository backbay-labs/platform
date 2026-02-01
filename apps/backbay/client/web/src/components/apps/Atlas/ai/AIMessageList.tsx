'use client';

import { memo, useRef, useEffect } from 'react';
import styled from 'styled-components';
import type { AIMessage } from './aiContextStore';

const Container = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const Message = styled.div<{ $role: 'user' | 'assistant' | 'system' }>`
  max-width: 85%;
  padding: 10px 14px;
  border-radius: 8px;
  align-self: ${({ $role }) => ($role === 'user' ? 'flex-end' : 'flex-start')};
  background: ${({ $role, theme }) =>
    $role === 'user'
      ? theme.colors.gold + '22'
      : $role === 'system'
      ? theme.colors.bgRaised
      : theme.colors.bgBase};
  border: 1px solid ${({ $role, theme }) =>
    $role === 'user' ? theme.colors.gold + '44' : theme.colors.borderSubtle};
`;

const MessageContent = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  line-height: 1.5;
  color: ${({ theme }) => theme.colors.textBase};
  white-space: pre-wrap;
`;

const MessageMeta = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-top: 6px;
`;

const EmptyState = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const EmptyIcon = styled.span`
  font-size: 32px;
  opacity: 0.5;
`;

const EmptyText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
`;

interface AIMessageListProps {
  messages: AIMessage[];
  isStreaming?: boolean;
}

export const AIMessageList = memo(function AIMessageList({
  messages,
  isStreaming,
}: AIMessageListProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [messages]);

  if (messages.length === 0) {
    return (
      <EmptyState>
        <EmptyIcon>{'\u25C9'}</EmptyIcon>
        <EmptyText>Ask me anything about the market</EmptyText>
      </EmptyState>
    );
  }

  return (
    <Container ref={containerRef}>
      {messages.map((msg) => (
        <Message key={msg.id} $role={msg.role}>
          <MessageContent>{msg.content}</MessageContent>
          <MessageMeta>
            {new Date(msg.timestamp).toLocaleTimeString()}
          </MessageMeta>
        </Message>
      ))}
      {isStreaming && (
        <Message $role="assistant">
          <MessageContent>Thinking...</MessageContent>
        </Message>
      )}
    </Container>
  );
});
