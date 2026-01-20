'use client';

import { useState, useRef, useCallback, memo } from 'react';
import styled from 'styled-components';

const Container = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const InputWrapper = styled.div`
  flex: 1;
  position: relative;
`;

const TextArea = styled.textarea`
  width: 100%;
  min-height: 40px;
  max-height: 120px;
  padding: 10px 12px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  line-height: 1.4;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 4px;
  color: ${({ theme }) => theme.colors.textBase};
  resize: none;

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const SendButton = styled.button<{ $disabled: boolean }>`
  padding: 10px 16px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  background: ${({ $disabled, theme }) =>
    $disabled ? theme.colors.bgRaised : theme.colors.gold};
  border: none;
  border-radius: 4px;
  color: ${({ $disabled, theme }) =>
    $disabled ? theme.colors.textMuted : theme.colors.bgVoid};
  cursor: ${({ $disabled }) => ($disabled ? 'not-allowed' : 'pointer')};
  transition: all 0.15s ease;

  &:hover:not(:disabled) {
    opacity: 0.9;
  }
`;

const ContextBadge = styled.div`
  position: absolute;
  top: -8px;
  left: 12px;
  padding: 2px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

interface AIChatInputProps {
  onSend: (message: string) => void;
  disabled?: boolean;
  placeholder?: string;
  contextLabel?: string;
}

export const AIChatInput = memo(function AIChatInput({
  onSend,
  disabled = false,
  placeholder = 'Ask about the market...',
  contextLabel,
}: AIChatInputProps) {
  const [value, setValue] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSubmit = useCallback(() => {
    if (!value.trim() || disabled) return;
    onSend(value.trim());
    setValue('');
  }, [value, disabled, onSend]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSubmit();
      }
    },
    [handleSubmit]
  );

  return (
    <Container>
      <InputWrapper>
        {contextLabel && <ContextBadge>{contextLabel}</ContextBadge>}
        <TextArea
          ref={textareaRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          rows={1}
        />
      </InputWrapper>
      <SendButton $disabled={disabled || !value.trim()} onClick={handleSubmit}>
        Send
      </SendButton>
    </Container>
  );
});
