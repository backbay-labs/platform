'use client';

/**
 * PanelHelpOverlay - Displays keyboard shortcuts available for the focused panel
 */

import { useCallback, useEffect } from 'react';
import styled from 'styled-components';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface Shortcut {
  key: string;
  description: string;
  enabled?: boolean;
}

interface PanelHelpOverlayProps {
  shortcuts: Shortcut[];
  onClose: () => void;
}

const Overlay = styled.div`
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.85);
  backdrop-filter: blur(4px);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  z-index: 100;
  padding: 16px;
`;

const Title = styled.h3`
  color: var(--gold, #d4a84b);
  font-family: 'JetBrains Mono', monospace;
  font-size: 14px;
  font-weight: 600;
  margin: 0 0 16px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

const ShortcutList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const ShortcutItem = styled.li`
  display: flex;
  align-items: center;
  gap: 12px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
`;

const KeyBadge = styled.kbd`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
  padding: 0 8px;
  background: var(--gold, #d4a84b);
  color: #000;
  border-radius: 4px;
  font-weight: 600;
  font-size: 11px;
`;

const Description = styled.span`
  color: var(--text-secondary, #a0a0a0);
`;

const CloseHint = styled.p`
  margin: 16px 0 0;
  color: var(--text-muted, #666);
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
`;

const CloseButton = styled.button`
  position: absolute;
  top: 12px;
  right: 12px;
  background: none;
  border: none;
  color: var(--text-muted, #888);
  font-size: 16px;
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

export function PanelHelpOverlay({ shortcuts, onClose }: PanelHelpOverlayProps) {
  // Focus trap for modal accessibility - Escape closes the overlay
  const { containerRef } = useFocusTrap<HTMLDivElement>({
    isActive: true, // This component is only rendered when open
    onEscape: onClose,
    autoFocus: true,
    restoreFocus: true,
  });

  // Handle ? key to close (in addition to Escape handled by focus trap)
  const handleQuestionKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === '?') {
      e.preventDefault();
      onClose();
    }
  }, [onClose]);

  useEffect(() => {
    window.addEventListener('keydown', handleQuestionKeyDown);
    return () => window.removeEventListener('keydown', handleQuestionKeyDown);
  }, [handleQuestionKeyDown]);

  return (
    <Overlay
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label="Panel keyboard shortcuts"
      onClick={onClose}
    >
      <CloseButton onClick={onClose} aria-label="Close">x</CloseButton>
      <Title>Panel Shortcuts</Title>
      <ShortcutList role="list">
        {shortcuts.map(({ key, description }) => (
          <ShortcutItem key={key} role="listitem">
            <KeyBadge>{key}</KeyBadge>
            <Description>{description}</Description>
          </ShortcutItem>
        ))}
      </ShortcutList>
      <CloseHint>Press ? or Esc to close</CloseHint>
    </Overlay>
  );
}

export default PanelHelpOverlay;
