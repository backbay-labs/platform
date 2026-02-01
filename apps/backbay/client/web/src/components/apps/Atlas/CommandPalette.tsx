'use client';

/**
 * CommandPalette - F2 searchable command palette
 */

import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import styled from 'styled-components';
import { useFocusTrap } from './hooks/useFocusTrap';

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
  color: var(--text-base, #ccc);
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

  // Focus trap for modal accessibility
  const { containerRef } = useFocusTrap<HTMLDivElement>({
    isActive: isOpen,
    autoFocus: false, // We handle focus manually via inputRef
    restoreFocus: true,
  });

  // Step 1: Group commands (only recomputes when commands array changes)
  const groupedCommands = useMemo(() => {
    return commands.reduce((acc, cmd) => {
      const category = cmd.category || 'General';
      if (!acc[category]) acc[category] = [];
      acc[category].push(cmd);
      return acc;
    }, {} as Record<string, Command[]>);
  }, [commands]);

  // Step 2: Filter grouped commands (recomputes on query change, but grouping is cached)
  const filteredGroups = useMemo(() => {
    if (!query.trim()) return groupedCommands;

    const filtered: Record<string, Command[]> = {};
    const lowerQuery = query.toLowerCase();

    Object.entries(groupedCommands).forEach(([category, cmds]) => {
      const matching = cmds.filter(cmd =>
        cmd.label.toLowerCase().includes(lowerQuery) ||
        cmd.id.toLowerCase().includes(lowerQuery)
      );
      if (matching.length > 0) {
        filtered[category] = matching;
      }
    });

    return filtered;
  }, [groupedCommands, query]);

  // Flat list of filtered commands for keyboard navigation
  const filteredCommands = useMemo(() => {
    return Object.values(filteredGroups).flat();
  }, [filteredGroups]);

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

  // Pre-compute flat index lookup to avoid mutation during render
  const commandIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    let index = 0;
    Object.entries(filteredGroups).forEach(([, cmds]) => {
      cmds.forEach(cmd => {
        map.set(cmd.id, index++);
      });
    });
    return map;
  }, [filteredGroups]);

  return (
    <Overlay $isOpen={isOpen} onClick={onClose} aria-modal="true" role="dialog">
      <Container ref={containerRef} onClick={e => e.stopPropagation()}>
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
            Object.entries(filteredGroups).map(([category, cmds]) => (
              <div key={category}>
                <CategoryHeader>{category}</CategoryHeader>
                {cmds.map(cmd => {
                  const index = commandIndexMap.get(cmd.id) ?? 0;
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
