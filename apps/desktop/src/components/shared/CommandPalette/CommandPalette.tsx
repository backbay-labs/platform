/**
 * Command Palette
 *
 * Spotlight-style command palette accessible via Cmd+K.
 * Provides unified access to navigation, actions, and integrations.
 */

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import { createPortal } from 'react-dom';
import type { Command, CommandCategory } from './types';
import { CATEGORY_INFO } from './types';
import { searchCommands, groupCommandsByCategory, subscribe, getAllCommands } from './registry';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [commands, setCommands] = useState<Command[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Subscribe to command registry changes
  useEffect(() => {
    const update = () => setCommands(getAllCommands());
    update();
    return subscribe(update);
  }, []);

  // Filter commands based on query
  const filteredCommands = useMemo(() => {
    return searchCommands(query);
  }, [query, commands]);

  // Group by category
  const groupedCommands = useMemo(() => {
    const groups = groupCommandsByCategory(filteredCommands);

    // Sort categories by order and filter empty
    const sortedCategories = (Object.keys(CATEGORY_INFO) as CommandCategory[])
      .sort((a, b) => CATEGORY_INFO[a].order - CATEGORY_INFO[b].order)
      .filter((cat) => (groups.get(cat)?.length ?? 0) > 0);

    return sortedCategories.map((cat) => ({
      category: cat,
      info: CATEGORY_INFO[cat],
      commands: groups.get(cat) || [],
    }));
  }, [filteredCommands]);

  // Flat list for keyboard navigation
  const flatCommands = useMemo(() => {
    return groupedCommands.flatMap((g) => g.commands);
  }, [groupedCommands]);

  // Reset selection when query changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [isOpen]);

  // Scroll selected item into view
  useEffect(() => {
    if (listRef.current && selectedIndex >= 0) {
      const items = listRef.current.querySelectorAll('.command-item');
      items[selectedIndex]?.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

  // Execute selected command
  const executeSelected = useCallback(async () => {
    const command = flatCommands[selectedIndex];
    if (command) {
      onClose();
      try {
        await command.execute();
      } catch (error) {
        console.error('Command execution failed:', error);
      }
    }
  }, [flatCommands, selectedIndex, onClose]);

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex((i) => Math.min(i + 1, flatCommands.length - 1));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex((i) => Math.max(i - 1, 0));
          break;
        case 'Enter':
          e.preventDefault();
          executeSelected();
          break;
        case 'Escape':
          e.preventDefault();
          onClose();
          break;
        case 'Tab':
          e.preventDefault();
          if (e.shiftKey) {
            setSelectedIndex((i) => Math.max(i - 1, 0));
          } else {
            setSelectedIndex((i) => Math.min(i + 1, flatCommands.length - 1));
          }
          break;
      }
    },
    [flatCommands.length, executeSelected, onClose]
  );

  // Global keyboard shortcut
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Cmd/Ctrl + K to toggle
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (isOpen) {
          onClose();
        }
      }
    };

    document.addEventListener('keydown', handleGlobalKeyDown);
    return () => document.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div className="command-palette-overlay" onClick={onClose}>
      <div
        className="command-palette"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search input */}
        <div className="command-palette__search">
          <span className="command-palette__search-icon">⌘</span>
          <input
            ref={inputRef}
            type="text"
            className="command-palette__input"
            placeholder="Type a command or search..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
          />
          {query && (
            <button
              className="command-palette__clear"
              onClick={() => setQuery('')}
            >
              ×
            </button>
          )}
        </div>

        {/* Results */}
        <div ref={listRef} className="command-palette__results">
          {flatCommands.length === 0 ? (
            <div className="command-palette__empty">
              <span className="command-palette__empty-icon">🔍</span>
              <p>No commands found</p>
              {query && <p className="command-palette__empty-hint">Try a different search term</p>}
            </div>
          ) : (
            groupedCommands.map((group) => (
              <div key={group.category} className="command-palette__group">
                <div className="command-palette__group-header">
                  <span>{group.info.icon}</span>
                  <span>{group.info.label}</span>
                </div>
                {group.commands.map((cmd) => {
                  const globalIndex = flatCommands.indexOf(cmd);
                  return (
                    <CommandItem
                      key={cmd.id}
                      command={cmd}
                      isSelected={globalIndex === selectedIndex}
                      onSelect={() => {
                        setSelectedIndex(globalIndex);
                        executeSelected();
                      }}
                      onHover={() => setSelectedIndex(globalIndex)}
                    />
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="command-palette__footer">
          <div className="command-palette__hints">
            <span><kbd>↑↓</kbd> navigate</span>
            <span><kbd>↵</kbd> select</span>
            <span><kbd>esc</kbd> close</span>
          </div>
          <span className="command-palette__count">
            {flatCommands.length} command{flatCommands.length !== 1 ? 's' : ''}
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}

// =============================================================================
// Command Item Component
// =============================================================================

interface CommandItemProps {
  command: Command;
  isSelected: boolean;
  onSelect: () => void;
  onHover: () => void;
}

function CommandItem({ command, isSelected, onSelect, onHover }: CommandItemProps) {
  return (
    <button
      className={`command-item ${isSelected ? 'command-item--selected' : ''}`}
      onClick={onSelect}
      onMouseEnter={onHover}
    >
      {command.icon && <span className="command-item__icon">{command.icon}</span>}
      <div className="command-item__content">
        <span className="command-item__label">{command.label}</span>
        {command.description && (
          <span className="command-item__description">{command.description}</span>
        )}
      </div>
      {command.shortcut && (
        <kbd className="command-item__shortcut">{command.shortcut}</kbd>
      )}
    </button>
  );
}

export default CommandPalette;
