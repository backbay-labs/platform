/**
 * CommandPalette - Enhanced command palette with fuzzy search
 *
 * Features:
 * - Fuzzy search with scoring and character highlighting
 * - Keywords support for better discoverability
 * - Description field for context
 * - Recent items tracking with localStorage
 * - Keyboard-first navigation
 * - Grouped results with custom labels
 */

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { SigilIcon } from "./SigilIcon";
import type { SigilName } from "./sigils";

// =============================================================================
// Types
// =============================================================================

export interface CommandItem {
  id: string;
  type: "command" | "navigation" | "issue" | "world" | "run" | "recent" | "action";
  title: string;
  description?: string;
  shortcut?: string;
  keywords?: string[];
  icon?: string;
  isSigil?: boolean;
  action?: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  items: CommandItem[];
  onSelect?: (item: CommandItem) => void;
  placeholder?: string;
  recentKey?: string;
  maxRecent?: number;
}

// =============================================================================
// Fuzzy Search with Scoring
// =============================================================================

interface FuzzyMatch {
  score: number;
  indices: number[];
}

function fuzzyMatch(query: string, text: string): FuzzyMatch | null {
  const q = query.toLowerCase();
  const t = text.toLowerCase();

  if (!q) return { score: 0, indices: [] };

  const indices: number[] = [];
  let qi = 0;
  let consecutiveBonus = 0;
  let score = 0;

  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      indices.push(ti);

      // Scoring: consecutive matches get bonus
      if (indices.length > 1 && ti === indices[indices.length - 2] + 1) {
        consecutiveBonus += 5;
      } else {
        consecutiveBonus = 0;
      }

      // Word boundary bonus
      if (ti === 0 || t[ti - 1] === " " || t[ti - 1] === "-" || t[ti - 1] === "_") {
        score += 10;
      }

      score += 1 + consecutiveBonus;
      qi++;
    }
  }

  if (qi !== q.length) return null;

  // Prefer shorter strings (more relevant)
  score -= t.length * 0.1;

  // Exact match bonus
  if (t === q) score += 100;

  return { score, indices };
}

function searchItem(query: string, item: CommandItem): { score: number; titleIndices: number[] } | null {
  // Search title
  const titleMatch = fuzzyMatch(query, item.title);

  // Search keywords
  let keywordScore = 0;
  if (item.keywords) {
    for (const keyword of item.keywords) {
      const match = fuzzyMatch(query, keyword);
      if (match) {
        keywordScore = Math.max(keywordScore, match.score * 0.8); // Keywords slightly less important
      }
    }
  }

  // Search description
  let descScore = 0;
  if (item.description) {
    const match = fuzzyMatch(query, item.description);
    if (match) {
      descScore = match.score * 0.5; // Description less important
    }
  }

  const totalScore = Math.max(titleMatch?.score ?? 0, keywordScore, descScore);

  if (totalScore === 0 && query) return null;

  return {
    score: totalScore,
    titleIndices: titleMatch?.indices ?? [],
  };
}

// =============================================================================
// Recent Items Storage
// =============================================================================

function getRecentItems(key: string): string[] {
  try {
    const stored = localStorage.getItem(`command-palette-recent-${key}`);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

function saveRecentItem(key: string, itemId: string, maxRecent: number): void {
  try {
    const recent = getRecentItems(key);
    const filtered = recent.filter((id) => id !== itemId);
    const updated = [itemId, ...filtered].slice(0, maxRecent);
    localStorage.setItem(`command-palette-recent-${key}`, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
}

// =============================================================================
// Highlight Component
// =============================================================================

function HighlightedText({
  text,
  indices,
  className,
}: {
  text: string;
  indices: number[];
  className?: string;
}) {
  if (indices.length === 0) {
    return <span className={className}>{text}</span>;
  }

  const parts: React.ReactNode[] = [];
  let lastIndex = 0;

  for (const idx of indices) {
    if (idx > lastIndex) {
      parts.push(<span key={`text-${lastIndex}`}>{text.slice(lastIndex, idx)}</span>);
    }
    parts.push(
      <span key={`match-${idx}`} className="command-palette-match">
        {text[idx]}
      </span>
    );
    lastIndex = idx + 1;
  }

  if (lastIndex < text.length) {
    parts.push(<span key={`text-${lastIndex}`}>{text.slice(lastIndex)}</span>);
  }

  return <span className={className}>{parts}</span>;
}

// =============================================================================
// Type Labels and Order
// =============================================================================

const TYPE_LABELS: Record<string, string> = {
  recent: "Recent",
  command: "Commands",
  action: "Actions",
  navigation: "Navigation",
  issue: "Issues",
  world: "Worlds",
  run: "Runs",
};

const TYPE_ORDER = ["recent", "command", "action", "navigation", "issue", "world", "run"];

// =============================================================================
// CommandPalette Component
// =============================================================================

export function CommandPalette({
  isOpen,
  onClose,
  items = [],
  onSelect,
  placeholder = "Search commands, issues, worlds...",
  recentKey = "global",
  maxRecent = 5,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Get recent items
  const recentIds = useMemo(() => getRecentItems(recentKey), [recentKey, isOpen]);

  // Filter and score items
  const { filteredItems, matchData } = useMemo(() => {
    const results: Array<{ item: CommandItem; score: number; titleIndices: number[] }> = [];

    for (const item of items) {
      const match = searchItem(query, item);
      if (match) {
        // Boost recent items
        const recentBoost = recentIds.includes(item.id) ? 50 : 0;
        results.push({
          item,
          score: match.score + recentBoost,
          titleIndices: match.titleIndices,
        });
      }
    }

    // Sort by score descending
    results.sort((a, b) => b.score - a.score);

    return {
      filteredItems: results.map((r) => r.item),
      matchData: new Map(results.map((r) => [r.item.id, r.titleIndices])),
    };
  }, [items, query, recentIds]);

  // Group filtered items, with recent items marked
  const groupedItems = useMemo(() => {
    const groups: Record<string, CommandItem[]> = {};

    // Add recent items as a separate group (only when no query)
    if (!query.trim()) {
      const recentItems = items.filter((item) => recentIds.includes(item.id));
      if (recentItems.length > 0) {
        groups["recent"] = recentItems.slice(0, maxRecent);
      }
    }

    // Group the rest
    for (const item of filteredItems) {
      if (groups["recent"]?.some((r) => r.id === item.id)) continue; // Skip if in recent
      const type = item.type;
      if (!groups[type]) {
        groups[type] = [];
      }
      groups[type].push(item);
    }

    return groups;
  }, [filteredItems, query, recentIds, items, maxRecent]);

  // Flatten for keyboard navigation
  const flatItems = useMemo(() => {
    const result: CommandItem[] = [];
    for (const type of TYPE_ORDER) {
      if (groupedItems[type]) {
        result.push(...groupedItems[type]);
      }
    }
    // Add any remaining types
    for (const [type, typeItems] of Object.entries(groupedItems)) {
      if (!TYPE_ORDER.includes(type)) {
        result.push(...typeItems);
      }
    }
    return result;
  }, [groupedItems]);

  // Reset state when opening
  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Keep selected index in bounds
  useEffect(() => {
    if (selectedIndex >= flatItems.length) {
      setSelectedIndex(Math.max(0, flatItems.length - 1));
    }
  }, [flatItems.length, selectedIndex]);

  // Scroll selected item into view
  useEffect(() => {
    const selectedEl = listRef.current?.querySelector('[data-selected="true"]');
    if (selectedEl) {
      selectedEl.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex]);

  // Handle item selection
  const handleSelect = useCallback(
    (item: CommandItem) => {
      saveRecentItem(recentKey, item.id, maxRecent);
      item.action?.();
      onSelect?.(item);
      onClose();
    },
    [recentKey, maxRecent, onSelect, onClose]
  );

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          setSelectedIndex((i) => Math.min(i + 1, flatItems.length - 1));
          break;
        case "ArrowUp":
          e.preventDefault();
          setSelectedIndex((i) => Math.max(i - 1, 0));
          break;
        case "Enter":
          e.preventDefault();
          if (flatItems[selectedIndex]) {
            handleSelect(flatItems[selectedIndex]);
          }
          break;
        case "Escape":
          e.preventDefault();
          onClose();
          break;
        case "Tab":
          e.preventDefault();
          if (e.shiftKey) {
            setSelectedIndex((i) => Math.max(i - 1, 0));
          } else {
            setSelectedIndex((i) => Math.min(i + 1, flatItems.length - 1));
          }
          break;
      }
    },
    [flatItems, selectedIndex, handleSelect, onClose]
  );

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        className="command-palette-overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
      >
        {/* Backdrop */}
        <motion.div
          className="command-palette-backdrop"
          onClick={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        />

        {/* Palette */}
        <motion.div
          className="command-palette"
          initial={{ opacity: 0, y: -20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.98 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
        >
          {/* Search Input */}
          <div className="command-palette-header">
            <div className="command-palette-search-icon">
              <svg viewBox="0 0 16 16" fill="currentColor" width="16" height="16">
                <path d="M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001c.03.04.062.078.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1.007 1.007 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z" />
              </svg>
            </div>
            <input
              ref={inputRef}
              type="text"
              className="command-palette-input"
              placeholder={placeholder}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelectedIndex(0);
              }}
              onKeyDown={handleKeyDown}
            />
            <kbd className="command-palette-shortcut">⌘K</kbd>
          </div>

          {/* Results */}
          <div ref={listRef} className="command-palette-list">
            {flatItems.length === 0 ? (
              <div className="command-palette-empty">
                <span className="command-palette-empty-icon">🔍</span>
                <span>No results found</span>
              </div>
            ) : (
              TYPE_ORDER.filter((type) => groupedItems[type]?.length > 0).map((type) => (
                <div key={type} className="command-palette-group">
                  <div className="command-palette-group-label">{TYPE_LABELS[type] || type}</div>
                  {groupedItems[type].map((item) => {
                    const index = flatItems.indexOf(item);
                    const isSelected = index === selectedIndex;
                    const titleIndices = matchData.get(item.id) ?? [];

                    return (
                      <div
                        key={item.id}
                        data-selected={isSelected}
                        className={`command-palette-item ${isSelected ? "selected" : ""}`}
                        onClick={() => handleSelect(item)}
                        onMouseEnter={() => setSelectedIndex(index)}
                      >
                        <div className="command-palette-item-main">
                          {item.icon && (
                            <span className="command-palette-item-icon">
                              {item.isSigil ? (
                                <SigilIcon name={item.icon as SigilName} size={16} />
                              ) : (
                                item.icon
                              )}
                            </span>
                          )}
                          <div className="command-palette-item-content">
                            <HighlightedText
                              text={item.title}
                              indices={titleIndices}
                              className="command-palette-item-title"
                            />
                            {item.description && (
                              <span className="command-palette-item-desc">{item.description}</span>
                            )}
                          </div>
                        </div>
                        {item.shortcut && (
                          <kbd className="command-palette-item-shortcut">{item.shortcut}</kbd>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="command-palette-footer">
            <span className="command-palette-hint">
              <kbd>↑↓</kbd> navigate
            </span>
            <span className="command-palette-hint">
              <kbd>↵</kbd> select
            </span>
            <span className="command-palette-hint">
              <kbd>esc</kbd> close
            </span>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

export default CommandPalette;
