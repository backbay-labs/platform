'use client';

/**
 * PanelWrapper - Wrapper providing focus and keyboard support to panels
 */

import { useState, useCallback, type ReactNode } from 'react';
import styled from 'styled-components';
import { usePanelFocusable } from '../hooks/usePanelFocus';
import { usePanelKeyboard } from '../hooks/usePanelKeyboard';
import { PanelHelpOverlay } from './PanelHelpOverlay';

interface PanelWrapperProps {
  panelId: string;
  children: ReactNode;
  onRefresh?: () => void;
  onExport?: () => void;
  isExpanded?: boolean;
  onExpandToggle?: () => void;
  className?: string;
}

const Container = styled.div<{ $isFocused: boolean }>`
  position: relative;
  height: 100%;
  outline: none;
  border-radius: 4px;
  transition: box-shadow 0.2s;

  ${({ $isFocused }) => $isFocused && `
    box-shadow: 0 0 0 2px var(--gold, #d4a84b);
  `}

  &:focus {
    outline: none;
  }

  &:focus-visible {
    box-shadow: 0 0 0 2px var(--gold, #d4a84b);
  }
`;

const FocusIndicator = styled.div<{ $visible: boolean }>`
  position: absolute;
  top: 4px;
  right: 4px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--gold, #d4a84b);
  opacity: ${({ $visible }) => $visible ? 1 : 0};
  transition: opacity 0.2s;
  pointer-events: none;
  z-index: 10;
`;

export function PanelWrapper({
  panelId,
  children,
  onRefresh,
  onExport,
  isExpanded = false,
  onExpandToggle,
  className,
}: PanelWrapperProps) {
  const [showHelp, setShowHelp] = useState(false);
  const { isFocused, focusProps } = usePanelFocusable(panelId);

  const handleHelp = useCallback(() => {
    setShowHelp(prev => !prev);
  }, []);

  const { shortcuts } = usePanelKeyboard({
    panelId,
    isFocused,
    onRefresh,
    onExpand: onExpandToggle,
    onExport,
    onHelp: handleHelp,
  });

  return (
    <Container
      {...focusProps}
      $isFocused={isFocused}
      className={className}
      role="region"
      aria-label={`Panel ${panelId}`}
    >
      <FocusIndicator $visible={isFocused} aria-hidden />
      {children}
      {showHelp && (
        <PanelHelpOverlay
          shortcuts={shortcuts}
          onClose={() => setShowHelp(false)}
        />
      )}
    </Container>
  );
}

export default PanelWrapper;
