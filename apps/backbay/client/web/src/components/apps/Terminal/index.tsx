'use client';

import { useState, useRef, useEffect, useCallback, type KeyboardEvent } from 'react';
import styled from 'styled-components';
import { useCommandInterpreter, type OutputLine } from './useCommandInterpreter';
import { WELCOME_MESSAGE } from '@/content/terminal/responses';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: rgba(10, 10, 10, 0.98);
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 13px;
  line-height: 1.5;
`;

const Output = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  white-space: pre-wrap;
  word-break: break-word;

  &::-webkit-scrollbar {
    width: 6px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
    border-radius: 3px;
  }
`;

const Line = styled.div<{ $type: OutputLine['type'] }>`
  color: ${({ theme, $type }) => {
    switch ($type) {
      case 'input':
        return theme.colors.gold;
      case 'error':
        return '#c44';
      case 'system':
        return theme.colors.steelBright;
      default:
        return theme.colors.textDim;
    }
  }};
`;

const InputLine = styled.div`
  display: flex;
  align-items: center;
  padding: 8px 16px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
`;

const Prompt = styled.span`
  color: ${({ theme }) => theme.colors.gold};
  margin-right: 8px;
  user-select: none;
`;

const Input = styled.input`
  flex: 1;
  background: transparent;
  border: none;
  outline: none;
  font-family: inherit;
  font-size: inherit;
  color: ${({ theme }) => theme.colors.textBase};
  caret-color: ${({ theme }) => theme.colors.gold};

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }
`;

const PROMPT = 'sanctum:backbay$ ';

interface TerminalProps {
  id: string;
}

export function Terminal({ id }: TerminalProps) {
  const [history, setHistory] = useState<OutputLine[]>([
    { type: 'output', content: WELCOME_MESSAGE },
  ]);
  const [input, setInput] = useState('');
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const outputRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { processCommand } = useCommandInterpreter();

  // Auto-scroll to bottom
  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [history]);

  // Focus input on mount and click
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleContainerClick = useCallback(() => {
    inputRef.current?.focus();
  }, []);

  const handleSubmit = useCallback(() => {
    if (!input.trim()) {
      setHistory((prev) => [
        ...prev,
        { type: 'input', content: `${PROMPT}` },
      ]);
      return;
    }

    // Add input to history display
    const newHistory: OutputLine[] = [
      ...history,
      { type: 'input', content: `${PROMPT}${input}` },
    ];

    // Process command
    const output = processCommand(input);

    // Handle clear command
    if (output.some((o) => o.content === '__CLEAR__')) {
      setHistory([]);
      setInput('');
      return;
    }

    // Add output
    setHistory([...newHistory, ...output]);

    // Add to command history
    if (input.trim()) {
      setCommandHistory((prev) => [...prev, input]);
    }

    setInput('');
    setHistoryIndex(-1);
  }, [input, history, processCommand]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (commandHistory.length > 0) {
          const newIndex =
            historyIndex === -1
              ? commandHistory.length - 1
              : Math.max(0, historyIndex - 1);
          setHistoryIndex(newIndex);
          setInput(commandHistory[newIndex]);
        }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (historyIndex !== -1) {
          const newIndex = historyIndex + 1;
          if (newIndex >= commandHistory.length) {
            setHistoryIndex(-1);
            setInput('');
          } else {
            setHistoryIndex(newIndex);
            setInput(commandHistory[newIndex]);
          }
        }
      } else if (e.key === 'l' && e.ctrlKey) {
        e.preventDefault();
        setHistory([]);
      } else if (e.key === 'c' && e.ctrlKey) {
        e.preventDefault();
        setHistory((prev) => [
          ...prev,
          { type: 'input', content: `${PROMPT}${input}^C` },
        ]);
        setInput('');
      }
    },
    [handleSubmit, commandHistory, historyIndex, input]
  );

  return (
    <Container onClick={handleContainerClick}>
      <Output ref={outputRef}>
        {history.map((line, i) => (
          <Line key={i} $type={line.type}>
            {line.content}
          </Line>
        ))}
      </Output>
      <InputLine>
        <Prompt>{PROMPT}</Prompt>
        <Input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Enter command..."
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
        />
      </InputLine>
    </Container>
  );
}
