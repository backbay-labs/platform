'use client';

/**
 * KeyboardShortcutsOverlay - F1 help overlay showing all shortcuts
 */

import { useCallback, useEffect } from 'react';
import styled from 'styled-components';
import { useFocusTrap } from './hooks/useFocusTrap';

interface KeyboardShortcutsOverlayProps {
  isOpen: boolean;
  onClose: () => void;
}

const Overlay = styled.div<{ $isOpen: boolean }>`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.9);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  opacity: ${({ $isOpen }) => $isOpen ? 1 : 0};
  visibility: ${({ $isOpen }) => $isOpen ? 'visible' : 'hidden'};
  transition: opacity 0.2s, visibility 0.2s;
`;

const Container = styled.div`
  max-width: 800px;
  max-height: 80vh;
  overflow-y: auto;
  padding: 32px;
  background: var(--bg-surface, #141414);
  border: 1px solid var(--border-subtle, #333);
  border-radius: 8px;
`;

const Title = styled.h2`
  margin: 0 0 24px 0;
  font-family: var(--font-display, 'Cinzel', serif);
  font-size: 20px;
  color: var(--gold, #d4a84b);
  text-align: center;
`;

const SectionGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 24px;
`;

const Section = styled.div`
  background: var(--bg-base, #0a0a0a);
  border-radius: 4px;
  padding: 16px;
`;

const SectionTitle = styled.h3`
  margin: 0 0 12px 0;
  font-family: var(--font-mono);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-muted, #888);
`;

const ShortcutList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const ShortcutRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

const Keys = styled.div`
  display: flex;
  gap: 4px;
`;

const Key = styled.kbd`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
  padding: 0 6px;
  background: var(--bg-raised, #1a1a1a);
  border: 1px solid var(--border-subtle, #333);
  border-radius: 4px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-bright, #fff);
`;

const Description = styled.span`
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-base, #ccc);
  text-align: right;
`;

const CloseHint = styled.div`
  margin-top: 24px;
  text-align: center;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted, #888);
`;

const CloseButton = styled.button`
  position: absolute;
  top: 16px;
  right: 16px;
  background: none;
  border: none;
  color: var(--text-muted, #888);
  font-size: 20px;
  cursor: pointer;
  padding: 4px;
  line-height: 1;

  &:hover {
    color: var(--text-bright, #fff);
  }

  &:focus {
    outline: 2px solid var(--gold, #d4a84b);
    outline-offset: 2px;
  }
`;

const ContainerWrapper = styled.div`
  position: relative;
`;

const SHORTCUTS = {
  global: [
    { keys: ['/', '\u2318K'], description: 'Focus command input' },
    { keys: ['Esc'], description: 'Close panel / clear input' },
    { keys: ['Tab'], description: 'Cycle panel focus' },
    { keys: ['1-4'], description: 'Select anticipation' },
    { keys: ['\u2191', '\u2193'], description: 'Command history' },
    { keys: ['F1'], description: 'Show this help' },
    { keys: ['F2'], description: 'Command palette' },
  ],
  commandInput: [
    { keys: ['Tab'], description: 'Accept autocomplete' },
    { keys: ['Ctrl', 'Space'], description: 'Force show completions' },
    { keys: ['\u2318', 'Enter'], description: 'Execute and keep focus' },
  ],
  panel: [
    { keys: ['R'], description: 'Refresh data' },
    { keys: ['E'], description: 'Expand/restore' },
    { keys: ['X'], description: 'Export data' },
    { keys: ['?'], description: 'Panel shortcuts' },
  ],
  navigation: [
    { keys: ['\u2318', '['], description: 'Previous in trail' },
    { keys: ['\u2318', ']'], description: 'Next in trail' },
    { keys: ['\u2318', '1-9'], description: 'Jump to panel' },
  ],
};

export function KeyboardShortcutsOverlay({ isOpen, onClose }: KeyboardShortcutsOverlayProps) {
  // Focus trap for modal accessibility - handles Tab cycling and Escape
  const { containerRef } = useFocusTrap<HTMLDivElement>({
    isActive: isOpen,
    onEscape: onClose,
    autoFocus: true,
    restoreFocus: true,
  });

  // Handle F1 key to close (in addition to Escape handled by focus trap)
  const handleF1KeyDown = useCallback((e: KeyboardEvent) => {
    if (!isOpen) return;
    if (e.key === 'F1') {
      e.preventDefault();
      onClose();
    }
  }, [isOpen, onClose]);

  useEffect(() => {
    window.addEventListener('keydown', handleF1KeyDown);
    return () => window.removeEventListener('keydown', handleF1KeyDown);
  }, [handleF1KeyDown]);

  return (
    <Overlay $isOpen={isOpen} onClick={onClose} role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
      <ContainerWrapper ref={containerRef} onClick={e => e.stopPropagation()}>
        <Container>
          <CloseButton onClick={onClose} aria-label="Close">x</CloseButton>
          <Title>Keyboard Shortcuts</Title>
        <SectionGrid>
          <Section>
            <SectionTitle>Global</SectionTitle>
            <ShortcutList>
              {SHORTCUTS.global.map((s, i) => (
                <ShortcutRow key={i}>
                  <Keys>{s.keys.map((k, j) => <Key key={j}>{k}</Key>)}</Keys>
                  <Description>{s.description}</Description>
                </ShortcutRow>
              ))}
            </ShortcutList>
          </Section>

          <Section>
            <SectionTitle>Command Input</SectionTitle>
            <ShortcutList>
              {SHORTCUTS.commandInput.map((s, i) => (
                <ShortcutRow key={i}>
                  <Keys>{s.keys.map((k, j) => <Key key={j}>{k}</Key>)}</Keys>
                  <Description>{s.description}</Description>
                </ShortcutRow>
              ))}
            </ShortcutList>
          </Section>

          <Section>
            <SectionTitle>Panel (when focused)</SectionTitle>
            <ShortcutList>
              {SHORTCUTS.panel.map((s, i) => (
                <ShortcutRow key={i}>
                  <Keys>{s.keys.map((k, j) => <Key key={j}>{k}</Key>)}</Keys>
                  <Description>{s.description}</Description>
                </ShortcutRow>
              ))}
            </ShortcutList>
          </Section>

          <Section>
            <SectionTitle>Navigation</SectionTitle>
            <ShortcutList>
              {SHORTCUTS.navigation.map((s, i) => (
                <ShortcutRow key={i}>
                  <Keys>{s.keys.map((k, j) => <Key key={j}>{k}</Key>)}</Keys>
                  <Description>{s.description}</Description>
                </ShortcutRow>
              ))}
            </ShortcutList>
          </Section>
        </SectionGrid>
          <CloseHint>Press Escape or F1 to close</CloseHint>
        </Container>
      </ContainerWrapper>
    </Overlay>
  );
}

export default KeyboardShortcutsOverlay;
