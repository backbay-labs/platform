# Atlas Phase 4 Workstream A: Panel Keyboard Shortcuts & Focus Management

**Date:** 2026-01-20
**Status:** Ready for Execution

---

## Objective

Implement panel-level keyboard shortcuts and focus management system.

---

## Tasks

### Task 1: Create usePanelFocus Hook

Create `/src/components/apps/Atlas/hooks/usePanelFocus.ts`:

```typescript
'use client';

/**
 * usePanelFocus - Panel focus management hook
 *
 * Tracks which panel is focused and provides focus utilities.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

interface PanelFocusState {
  focusedPanelId: string | null;
  setFocusedPanel: (id: string | null) => void;
  isFocused: (id: string) => boolean;
}

// Global focus state (singleton pattern for cross-component access)
let globalFocusedPanelId: string | null = null;
const listeners = new Set<(id: string | null) => void>();

function notifyListeners(id: string | null) {
  globalFocusedPanelId = id;
  listeners.forEach(listener => listener(id));
}

export function usePanelFocus(): PanelFocusState {
  const [focusedPanelId, setFocusedPanelIdState] = useState<string | null>(globalFocusedPanelId);

  useEffect(() => {
    const listener = (id: string | null) => setFocusedPanelIdState(id);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const setFocusedPanel = useCallback((id: string | null) => {
    notifyListeners(id);
  }, []);

  const isFocused = useCallback((id: string) => {
    return focusedPanelId === id;
  }, [focusedPanelId]);

  return { focusedPanelId, setFocusedPanel, isFocused };
}

/**
 * Hook for individual panel focus behavior
 */
export function usePanelFocusable(panelId: string) {
  const { focusedPanelId, setFocusedPanel, isFocused } = usePanelFocus();
  const containerRef = useRef<HTMLDivElement>(null);

  const focus = useCallback(() => {
    setFocusedPanel(panelId);
    containerRef.current?.focus();
  }, [panelId, setFocusedPanel]);

  const blur = useCallback(() => {
    if (focusedPanelId === panelId) {
      setFocusedPanel(null);
    }
  }, [panelId, focusedPanelId, setFocusedPanel]);

  // Handle click to focus
  const handleClick = useCallback(() => {
    focus();
  }, [focus]);

  // Handle blur
  const handleBlur = useCallback((e: React.FocusEvent) => {
    // Only blur if focus is leaving the panel entirely
    if (!containerRef.current?.contains(e.relatedTarget as Node)) {
      blur();
    }
  }, [blur]);

  return {
    containerRef,
    isFocused: isFocused(panelId),
    focus,
    blur,
    handleClick,
    handleBlur,
    focusProps: {
      ref: containerRef,
      tabIndex: 0,
      onClick: handleClick,
      onBlur: handleBlur,
      'data-focused': isFocused(panelId),
      'aria-selected': isFocused(panelId),
    },
  };
}

export default usePanelFocus;
```

### Task 2: Create usePanelKeyboard Hook

Create `/src/components/apps/Atlas/hooks/usePanelKeyboard.ts`:

```typescript
'use client';

/**
 * usePanelKeyboard - Panel-level keyboard shortcuts
 *
 * Shortcuts:
 * - R: Refresh panel data
 * - E: Expand/restore panel
 * - X: Export panel data
 * - ?: Show help overlay
 */

import { useCallback, useEffect } from 'react';

interface PanelKeyboardOptions {
  panelId: string;
  isFocused: boolean;
  onRefresh?: () => void;
  onExpand?: () => void;
  onExport?: () => void;
  onHelp?: () => void;
  disabled?: boolean;
}

export function usePanelKeyboard({
  panelId,
  isFocused,
  onRefresh,
  onExpand,
  onExport,
  onHelp,
  disabled = false,
}: PanelKeyboardOptions) {
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (disabled || !isFocused) return;

    // Don't capture if user is typing in an input
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
      return;
    }

    switch (e.key.toLowerCase()) {
      case 'r':
        e.preventDefault();
        onRefresh?.();
        break;
      case 'e':
        e.preventDefault();
        onExpand?.();
        break;
      case 'x':
        e.preventDefault();
        onExport?.();
        break;
      case '?':
        e.preventDefault();
        onHelp?.();
        break;
    }
  }, [isFocused, disabled, onRefresh, onExpand, onExport, onHelp]);

  useEffect(() => {
    if (!isFocused) return;

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFocused, handleKeyDown]);

  return {
    shortcuts: [
      { key: 'R', description: 'Refresh data', enabled: !!onRefresh },
      { key: 'E', description: 'Expand/restore', enabled: !!onExpand },
      { key: 'X', description: 'Export data', enabled: !!onExport },
      { key: '?', description: 'Show help', enabled: !!onHelp },
    ].filter(s => s.enabled),
  };
}

export default usePanelKeyboard;
```

### Task 3: Create PanelWrapper Component

Create `/src/components/apps/Atlas/panels/PanelWrapper.tsx`:

```typescript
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
```

### Task 4: Create PanelHelpOverlay Component

Create `/src/components/apps/Atlas/panels/PanelHelpOverlay.tsx`:

```typescript
'use client';

/**
 * PanelHelpOverlay - Shows available keyboard shortcuts for a panel
 */

import { useEffect, useCallback } from 'react';
import styled from 'styled-components';

interface Shortcut {
  key: string;
  description: string;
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
  animation: fadeIn 0.15s ease-out;

  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }
`;

const Title = styled.h4`
  margin: 0 0 16px 0;
  font-family: var(--font-display, 'Cinzel', serif);
  font-size: 14px;
  color: var(--gold, #d4a84b);
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

const ShortcutList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const ShortcutRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const Key = styled.kbd`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 28px;
  height: 28px;
  padding: 0 8px;
  background: var(--bg-raised, #1a1a1a);
  border: 1px solid var(--border-subtle, #333);
  border-radius: 4px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-bright, #fff);
`;

const Description = styled.span`
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-base, #ccc);
`;

const CloseHint = styled.div`
  margin-top: 20px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-muted, #888);
`;

export function PanelHelpOverlay({ shortcuts, onClose }: PanelHelpOverlayProps) {
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === '?') {
      e.preventDefault();
      onClose();
    }
  }, [onClose]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  return (
    <Overlay onClick={onClose} role="dialog" aria-label="Panel shortcuts">
      <Title>Keyboard Shortcuts</Title>
      <ShortcutList>
        {shortcuts.map(({ key, description }) => (
          <ShortcutRow key={key}>
            <Key>{key}</Key>
            <Description>{description}</Description>
          </ShortcutRow>
        ))}
        <ShortcutRow>
          <Key>Esc</Key>
          <Description>Close this help</Description>
        </ShortcutRow>
      </ShortcutList>
      <CloseHint>Press ? or Escape to close</CloseHint>
    </Overlay>
  );
}

export default PanelHelpOverlay;
```

### Task 5: Update Hooks Index

Update `/src/components/apps/Atlas/hooks/index.ts` to export new hooks.

### Task 6: Update Panels Index

Update `/src/components/apps/Atlas/panels/index.ts` to export new components.

### Task 7: Verify TypeScript Compilation

```bash
cd /Users/connor/Medica/glia-fab/apps/backbay/client/web
bunx tsc --noEmit --skipLibCheck 2>&1 | grep -E "(usePanelFocus|usePanelKeyboard|PanelWrapper|PanelHelpOverlay)" | head -20
```

---

## Definition of Done

- [ ] usePanelFocus hook tracks focused panel across components
- [ ] usePanelKeyboard hook handles R, E, X, ? shortcuts
- [ ] PanelWrapper provides focus ring and keyboard support
- [ ] PanelHelpOverlay displays available shortcuts
- [ ] Focus indicator visible when panel is focused
- [ ] Shortcuts only fire when panel is focused
- [ ] TypeScript compiles without errors
