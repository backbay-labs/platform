# Atlas Phase 5 Workstream A: Keyboard Shortcuts Overlay & Command Palette

**Date:** 2026-01-20
**Status:** Ready for Execution

---

## Objective

Implement F1 keyboard shortcuts overlay and F2 command palette.

---

## Tasks

### Task 1: Create KeyboardShortcutsOverlay Component

Create `/src/components/apps/Atlas/KeyboardShortcutsOverlay.tsx`:

```typescript
'use client';

/**
 * KeyboardShortcutsOverlay - F1 help overlay showing all shortcuts
 */

import { useEffect, useCallback } from 'react';
import styled from 'styled-components';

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

const SHORTCUTS = {
  global: [
    { keys: ['/', '⌘K'], description: 'Focus command input' },
    { keys: ['Esc'], description: 'Close panel / clear input' },
    { keys: ['Tab'], description: 'Cycle panel focus' },
    { keys: ['1-4'], description: 'Select anticipation' },
    { keys: ['↑', '↓'], description: 'Command history' },
    { keys: ['F1'], description: 'Show this help' },
    { keys: ['F2'], description: 'Command palette' },
  ],
  commandInput: [
    { keys: ['Tab'], description: 'Accept autocomplete' },
    { keys: ['Ctrl', 'Space'], description: 'Force show completions' },
    { keys: ['⌘', 'Enter'], description: 'Execute and keep focus' },
  ],
  panel: [
    { keys: ['R'], description: 'Refresh data' },
    { keys: ['E'], description: 'Expand/restore' },
    { keys: ['X'], description: 'Export data' },
    { keys: ['?'], description: 'Panel shortcuts' },
  ],
  navigation: [
    { keys: ['⌘', '['], description: 'Previous in trail' },
    { keys: ['⌘', ']'], description: 'Next in trail' },
    { keys: ['⌘', '1-9'], description: 'Jump to panel' },
  ],
};

export function KeyboardShortcutsOverlay({ isOpen, onClose }: KeyboardShortcutsOverlayProps) {
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === 'F1') {
      e.preventDefault();
      onClose();
    }
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleKeyDown]);

  return (
    <Overlay $isOpen={isOpen} onClick={onClose} role="dialog" aria-label="Keyboard shortcuts">
      <Container onClick={e => e.stopPropagation()}>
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
    </Overlay>
  );
}

export default KeyboardShortcutsOverlay;
```

### Task 2: Create CommandPalette Component

Create `/src/components/apps/Atlas/CommandPalette.tsx`:

```typescript
'use client';

/**
 * CommandPalette - F2 searchable command palette
 */

import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import styled from 'styled-components';

interface Command {
  id: string;
  label: string;
  shortcut?: string;
  category: string;
  action: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  commands: Command[];
}

const Overlay = styled.div<{ $isOpen: boolean }>`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 15vh;
  z-index: 1000;
  opacity: ${({ $isOpen }) => $isOpen ? 1 : 0};
  visibility: ${({ $isOpen }) => $isOpen ? 'visible' : 'hidden'};
  transition: opacity 0.15s, visibility 0.15s;
`;

const Container = styled.div`
  width: 500px;
  max-height: 60vh;
  background: var(--bg-surface, #141414);
  border: 1px solid var(--border-subtle, #333);
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
`;

const SearchInput = styled.input`
  width: 100%;
  padding: 16px 20px;
  background: var(--bg-base, #0a0a0a);
  border: none;
  border-bottom: 1px solid var(--border-subtle, #333);
  font-family: var(--font-mono);
  font-size: 14px;
  color: var(--text-bright, #fff);
  outline: none;

  &::placeholder {
    color: var(--text-muted, #888);
  }
`;

const ResultsList = styled.div`
  max-height: calc(60vh - 60px);
  overflow-y: auto;
`;

const CategoryHeader = styled.div`
  padding: 8px 16px;
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-muted, #888);
  background: var(--bg-base, #0a0a0a);
  position: sticky;
  top: 0;
`;

const CommandItem = styled.button<{ $selected: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 10px 16px;
  background: ${({ $selected }) => $selected ? 'var(--bg-raised, #1a1a1a)' : 'transparent'};
  border: none;
  border-left: 2px solid ${({ $selected }) => $selected ? 'var(--gold, #d4a84b)' : 'transparent'};
  color: var(--text-base, #ccc);
  font-family: var(--font-mono);
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: background 0.1s, border-color 0.1s;

  &:hover {
    background: var(--bg-raised, #1a1a1a);
  }
`;

const CommandLabel = styled.span`
  color: ${({ theme }) => theme?.selected ? 'var(--gold, #d4a84b)' : 'var(--text-base, #ccc)'};
`;

const Shortcut = styled.span`
  font-size: 11px;
  color: var(--text-muted, #888);
`;

const NoResults = styled.div`
  padding: 24px;
  text-align: center;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-muted, #888);
`;

export function CommandPalette({ isOpen, onClose, commands }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Filter and group commands
  const filteredCommands = useMemo(() => {
    const q = query.toLowerCase();
    return commands.filter(cmd =>
      cmd.label.toLowerCase().includes(q) ||
      cmd.category.toLowerCase().includes(q)
    );
  }, [commands, query]);

  const groupedCommands = useMemo(() => {
    const groups: Record<string, Command[]> = {};
    filteredCommands.forEach(cmd => {
      if (!groups[cmd.category]) groups[cmd.category] = [];
      groups[cmd.category].push(cmd);
    });
    return groups;
  }, [filteredCommands]);

  // Reset on open
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const executeCommand = useCallback((cmd: Command) => {
    cmd.action();
    onClose();
  }, [onClose]);

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (!isOpen) return;

    switch (e.key) {
      case 'Escape':
      case 'F2':
        e.preventDefault();
        onClose();
        break;
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex(i => Math.min(i + 1, filteredCommands.length - 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex(i => Math.max(i - 1, 0));
        break;
      case 'Enter':
        e.preventDefault();
        if (filteredCommands[selectedIndex]) {
          executeCommand(filteredCommands[selectedIndex]);
        }
        break;
    }
  }, [isOpen, onClose, filteredCommands, selectedIndex, executeCommand]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // Reset selection when query changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  let flatIndex = 0;

  return (
    <Overlay $isOpen={isOpen} onClick={onClose}>
      <Container onClick={e => e.stopPropagation()}>
        <SearchInput
          ref={inputRef}
          type="text"
          placeholder="Type a command..."
          value={query}
          onChange={e => setQuery(e.target.value)}
          aria-label="Search commands"
        />
        <ResultsList role="listbox">
          {filteredCommands.length === 0 ? (
            <NoResults>No commands found</NoResults>
          ) : (
            Object.entries(groupedCommands).map(([category, cmds]) => (
              <div key={category}>
                <CategoryHeader>{category}</CategoryHeader>
                {cmds.map(cmd => {
                  const index = flatIndex++;
                  return (
                    <CommandItem
                      key={cmd.id}
                      $selected={index === selectedIndex}
                      onClick={() => executeCommand(cmd)}
                      role="option"
                      aria-selected={index === selectedIndex}
                    >
                      <CommandLabel>{cmd.label}</CommandLabel>
                      {cmd.shortcut && <Shortcut>{cmd.shortcut}</Shortcut>}
                    </CommandItem>
                  );
                })}
              </div>
            ))
          )}
        </ResultsList>
      </Container>
    </Overlay>
  );
}

export default CommandPalette;
```

### Task 3: Create useGlobalShortcuts Hook

Create `/src/components/apps/Atlas/hooks/useGlobalShortcuts.ts`:

```typescript
'use client';

/**
 * useGlobalShortcuts - Global keyboard shortcuts handler
 */

import { useEffect, useCallback } from 'react';

interface GlobalShortcutsOptions {
  onShowHelp: () => void;
  onShowPalette: () => void;
  onFocusCommand: () => void;
  disabled?: boolean;
}

export function useGlobalShortcuts({
  onShowHelp,
  onShowPalette,
  onFocusCommand,
  disabled = false,
}: GlobalShortcutsOptions) {
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (disabled) return;

    // Don't capture if in input (except for F-keys)
    const target = e.target as HTMLElement;
    const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;

    // F1 - Help overlay
    if (e.key === 'F1') {
      e.preventDefault();
      onShowHelp();
      return;
    }

    // F2 - Command palette
    if (e.key === 'F2') {
      e.preventDefault();
      onShowPalette();
      return;
    }

    if (isInput) return;

    // / or Cmd+K - Focus command
    if (e.key === '/' || (e.metaKey && e.key === 'k')) {
      e.preventDefault();
      onFocusCommand();
      return;
    }
  }, [disabled, onShowHelp, onShowPalette, onFocusCommand]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);
}

export default useGlobalShortcuts;
```

### Task 4: Update Atlas.tsx Integration

The parent component needs to integrate these overlays. Provide instructions for how Atlas.tsx should use:
- `useGlobalShortcuts` hook
- `KeyboardShortcutsOverlay` component
- `CommandPalette` component

### Task 5: Verify TypeScript Compilation

```bash
cd /Users/connor/Medica/glia-fab/apps/backbay/client/web
bunx tsc --noEmit --skipLibCheck 2>&1 | grep -E "(KeyboardShortcuts|CommandPalette|useGlobalShortcuts)" | head -20
```

---

## Definition of Done

- [ ] F1 opens keyboard shortcuts overlay with all shortcuts organized by context
- [ ] F2 opens searchable command palette
- [ ] Commands filterable by typing
- [ ] Arrow keys navigate command list
- [ ] Enter executes selected command
- [ ] Escape closes overlays
- [ ] TypeScript compiles without errors
