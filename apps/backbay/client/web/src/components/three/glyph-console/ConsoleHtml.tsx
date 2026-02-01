'use client';

import { Html } from '@react-three/drei';
import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import type { GlyphConsole3DProps } from './types';

interface ConsoleHtmlProps {
  recentExchanges: GlyphConsole3DProps['recentExchanges'];
  glyphState: GlyphConsole3DProps['glyphState'];
  onSubmit: (text: string) => void;
  htmlPortal?: React.RefObject<HTMLDivElement | null>;
}

const PLACEHOLDER_LINES = [
  'Confess your sins.',
  'Beg forgiveness.',
  'Name the work you will consecrate.',
  'Tell the angel what chaos we are in.',
];

const Panel = styled.div`
  margin: 0 auto;
  width: 520px;
  max-width: 90vw;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 16px;
  border-radius: 18px;
  border: 1px solid rgba(212, 168, 75, 0.35);
  background: rgba(0, 0, 0, 0.65);
  backdrop-filter: blur(16px);
  box-shadow: 0 18px 60px rgba(0, 0, 0, 0.85);
`;

const History = styled.div`
  max-height: 70px;
  overflow-y: auto;
  font-family: var(--font-mono);
  font-size: 11px;
  color: rgba(226, 232, 240, 0.8);
`;

const HistoryLine = styled.div`
  display: flex;
  gap: 6px;
`;

const HistoryRole = styled.span`
  color: rgba(212, 168, 75, 0.7);
`;

const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const Input = styled.textarea`
  width: 100%;
  resize: none;
  border-radius: 12px;
  border: 1px solid rgba(212, 168, 75, 0.35);
  background: rgba(0, 0, 0, 0.75);
  padding: 10px 12px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: rgba(248, 250, 252, 0.9);
  outline: none;

  &::placeholder {
    color: rgba(148, 163, 184, 0.8);
  }

  &:focus {
    border-color: rgba(212, 168, 75, 0.7);
  }
`;

const Footer = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: var(--font-mono);
  font-size: 10px;
  color: rgba(212, 168, 75, 0.6);
`;

const SubmitButton = styled.button`
  border-radius: 999px;
  border: 1px solid rgba(212, 168, 75, 0.6);
  background: rgba(212, 168, 75, 0.12);
  padding: 6px 12px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: rgba(212, 168, 75, 0.95);
  transition: all 0.2s ease;

  &:hover {
    background: rgba(212, 168, 75, 0.2);
  }
`;

export const ConsoleHtml: React.FC<ConsoleHtmlProps> = ({
  recentExchanges,
  glyphState,
  onSubmit,
  htmlPortal,
}) => {
  const [value, setValue] = useState('');
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [hasPlayedCarousel, setHasPlayedCarousel] = useState(false);

  useEffect(() => {
    if (hasPlayedCarousel) return;

    let i = 0;
    const lastIndex = PLACEHOLDER_LINES.length - 1;

    const id = setInterval(() => {
      if (i >= lastIndex) {
        setPlaceholderIndex(lastIndex);
        setHasPlayedCarousel(true);
        clearInterval(id);
        return;
      }
      i += 1;
      setPlaceholderIndex(i);
    }, 1400);

    return () => clearInterval(id);
  }, [hasPlayedCarousel]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
    setValue('');
  };

  const currentPlaceholder =
    PLACEHOLDER_LINES[hasPlayedCarousel ? PLACEHOLDER_LINES.length - 1 : placeholderIndex];

  return (
    <Html
      portal={htmlPortal as React.RefObject<HTMLElement> | undefined}
      transform={false}
      center
      position={[0, -0.5, 0]}
      zIndexRange={[100, 0]}
      style={{ pointerEvents: 'auto' }}
    >
      <Panel>
        {recentExchanges.length > 0 && (
          <History>
            {recentExchanges.slice(-3).map((msg) => (
              <HistoryLine key={msg.id}>
                <HistoryRole>{msg.role === 'user' ? 'you>' : 'angel>'}</HistoryRole>
                <span>{msg.text}</span>
              </HistoryLine>
            ))}
          </History>
        )}

        <Form onSubmit={handleSubmit}>
          <Input
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setHasPlayedCarousel(true);
            }}
            rows={2}
            placeholder={currentPlaceholder}
            onFocus={() => setHasPlayedCarousel(true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
          />
          <Footer>
            <span>
              {glyphState === 'thinking'
                ? 'The angel is weaving...'
                : 'Invoke missions, vows, schedules, or absolution.'}
            </span>
            <SubmitButton type="submit">Invoke Angel</SubmitButton>
          </Footer>
        </Form>
      </Panel>
    </Html>
  );
};
