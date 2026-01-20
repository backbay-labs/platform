'use client';

import { useState, useCallback, memo } from 'react';
import styled from 'styled-components';
import { useAIContextStore } from './aiContextStore';
import { AIMessageList } from './AIMessageList';
import { AIChatInput } from './AIChatInput';

const Container = styled.div<{ $expanded: boolean; $position: { x: number; y: number } }>`
  position: fixed;
  right: ${({ $position }) => $position.x}px;
  bottom: ${({ $position }) => $position.y}px;
  width: ${({ $expanded }) => ($expanded ? '380px' : '56px')};
  height: ${({ $expanded }) => ($expanded ? '500px' : '56px')};
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ $expanded }) => ($expanded ? '12px' : '50%')};
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
  overflow: hidden;
  transition: all 0.2s ease;
  z-index: 9999;
  display: flex;
  flex-direction: column;
`;

const OrbButton = styled.button`
  width: 56px;
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.gold};
  border: none;
  border-radius: 50%;
  cursor: pointer;
  font-size: 24px;
  transition: transform 0.15s ease;

  &:hover {
    transform: scale(1.05);
  }
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Title = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
`;

const CloseButton = styled.button`
  padding: 4px 8px;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  font-size: 16px;

  &:hover {
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const ContextBar = styled.div`
  padding: 8px 16px;
  background: ${({ theme }) => theme.colors.bgBase};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

interface AIOrbProps {
  onClose?: () => void;
}

export const AIOrb = memo(function AIOrb({ onClose }: AIOrbProps) {
  const [expanded, setExpanded] = useState(false);
  const [position] = useState({ x: 24, y: 24 });

  const messages = useAIContextStore((s) => s.messages);
  const isStreaming = useAIContextStore((s) => s.isStreaming);
  const addMessage = useAIContextStore((s) => s.addMessage);
  const focusedSymbol = useAIContextStore((s) => s.focusedSymbol);

  const handleSend = useCallback(
    (content: string) => {
      addMessage({ role: 'user', content });
      // TODO: Connect to actual AI backend
      setTimeout(() => {
        addMessage({
          role: 'assistant',
          content: `I received your message about "${content}". AI backend integration coming soon.`,
        });
      }, 500);
    },
    [addMessage]
  );

  if (!expanded) {
    return (
      <Container $expanded={false} $position={position}>
        <OrbButton onClick={() => setExpanded(true)} title="Open AI Assistant (Cmd+.)">
          {'\u25C9'}
        </OrbButton>
      </Container>
    );
  }

  return (
    <Container $expanded={true} $position={position}>
      <Header>
        <Title>AI Assistant</Title>
        <CloseButton onClick={() => setExpanded(false)}>{'\u00D7'}</CloseButton>
      </Header>
      {focusedSymbol && (
        <ContextBar>Context: {focusedSymbol}</ContextBar>
      )}
      <AIMessageList messages={messages} isStreaming={isStreaming} />
      <AIChatInput
        onSend={handleSend}
        contextLabel={focusedSymbol ? `Re: ${focusedSymbol}` : undefined}
      />
    </Container>
  );
});
