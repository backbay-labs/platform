'use client';

import { useCallback, memo } from 'react';
import styled from 'styled-components';
import { useAIContextStore } from './aiContextStore';
import { AIMessageList } from './AIMessageList';
import { AIChatInput } from './AIChatInput';

const Container = styled.div<{ $expanded: boolean }>`
  display: flex;
  flex-direction: column;
  height: ${({ $expanded }) => ($expanded ? '300px' : '0')};
  background: ${({ theme }) => theme.colors.bgVoid};
  border-top: ${({ $expanded, theme }) =>
    $expanded ? `1px solid ${theme.colors.borderMid}` : 'none'};
  transition: height 0.2s ease;
  overflow: hidden;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 16px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Title = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
`;

const Controls = styled.div`
  display: flex;
  gap: 8px;
`;

const ControlButton = styled.button`
  padding: 4px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 3px;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const Content = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
`;

interface AIStripProps {
  expanded: boolean;
  onToggle: () => void;
}

export const AIStrip = memo(function AIStrip({ expanded, onToggle }: AIStripProps) {
  const messages = useAIContextStore((s) => s.messages);
  const isStreaming = useAIContextStore((s) => s.isStreaming);
  const addMessage = useAIContextStore((s) => s.addMessage);
  const clearMessages = useAIContextStore((s) => s.clearMessages);

  const handleSend = useCallback(
    (content: string) => {
      addMessage({ role: 'user', content });
      // TODO: Connect to actual AI backend
      setTimeout(() => {
        addMessage({
          role: 'assistant',
          content: `Processing: "${content}". AI backend integration coming soon.`,
        });
      }, 500);
    },
    [addMessage]
  );

  if (!expanded) return null;

  return (
    <Container $expanded={expanded}>
      <Header>
        <Title>{'\u25C9'} AI Strip</Title>
        <Controls>
          <ControlButton onClick={clearMessages}>Clear</ControlButton>
          <ControlButton onClick={onToggle}>Collapse</ControlButton>
        </Controls>
      </Header>
      <Content>
        <AIMessageList messages={messages} isStreaming={isStreaming} />
        <AIChatInput onSend={handleSend} placeholder="Ask anything... (Cmd+J to toggle)" />
      </Content>
    </Container>
  );
});
