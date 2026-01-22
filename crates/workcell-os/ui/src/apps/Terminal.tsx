/**
 * Terminal App - Live agent command output with ANSI color support.
 *
 * Displays real-time terminal output from the workcell.
 * Supports ANSI escape codes for colored output including 256-color mode.
 *
 * Features:
 * - ANSI 256-color support
 * - Copy/paste support
 * - Selection highlighting
 * - Search within output (Cmd+F)
 * - Line wrapping toggle
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Search, X, Copy, Check, WrapText, AlignLeft } from 'lucide-react';
import { type TerminalOutput, onTerminalOutput } from '../ipc';

// ═══════════════════════════════════════════════════════════════════════════
// ANSI Parser (with 256-color and true-color support)
// ═══════════════════════════════════════════════════════════════════════════

interface ParsedSegment {
  text: string;
  style: React.CSSProperties;
}

// Standard 16 colors (0-15)
const ANSI_16_COLORS: string[] = [
  '#1a1a1a', // 0 Black
  '#e74c3c', // 1 Red
  '#2ecc71', // 2 Green
  '#f39c12', // 3 Yellow
  '#3498db', // 4 Blue
  '#9b59b6', // 5 Magenta
  '#1abc9c', // 6 Cyan
  '#ecf0f1', // 7 White
  '#666666', // 8 Bright Black
  '#ff6b6b', // 9 Bright Red
  '#4cd964', // 10 Bright Green
  '#ffd93d', // 11 Bright Yellow
  '#5dade2', // 12 Bright Blue
  '#c39bd3', // 13 Bright Magenta
  '#48c9b0', // 14 Bright Cyan
  '#ffffff', // 15 Bright White
];

// Generate 216-color cube (16-231)
function get256Color(code: number): string {
  if (code < 16) {
    return ANSI_16_COLORS[code];
  }
  if (code < 232) {
    // 216-color cube: 6x6x6
    const cubeIndex = code - 16;
    const r = Math.floor(cubeIndex / 36);
    const g = Math.floor((cubeIndex % 36) / 6);
    const b = cubeIndex % 6;
    const toHex = (v: number) => (v === 0 ? 0 : 55 + v * 40);
    return `rgb(${toHex(r)}, ${toHex(g)}, ${toHex(b)})`;
  }
  // Grayscale (232-255)
  const gray = (code - 232) * 10 + 8;
  return `rgb(${gray}, ${gray}, ${gray})`;
}

function parseANSI(text: string): ParsedSegment[] {
  const segments: ParsedSegment[] = [];
  // Match ANSI escape sequences
  const regex = /\x1b\[([0-9;]*)m/g;
  let lastIndex = 0;
  let currentStyle: React.CSSProperties = {};

  let match;
  while ((match = regex.exec(text)) !== null) {
    // Add text before this escape sequence
    if (match.index > lastIndex) {
      segments.push({
        text: text.slice(lastIndex, match.index),
        style: { ...currentStyle },
      });
    }

    // Parse the escape sequence
    const params = match[1].split(';').map(Number);
    let i = 0;
    while (i < params.length) {
      const code = params[i];

      if (code === 0) {
        // Reset
        currentStyle = {};
      } else if (code === 1) {
        // Bold
        currentStyle.fontWeight = 'bold';
      } else if (code === 2) {
        // Dim
        currentStyle.opacity = 0.7;
      } else if (code === 3) {
        // Italic
        currentStyle.fontStyle = 'italic';
      } else if (code === 4) {
        // Underline
        currentStyle.textDecoration = 'underline';
      } else if (code === 7) {
        // Inverse (swap fg/bg) - simplified implementation
        const prevColor = currentStyle.color || '#e0e0e0';
        const prevBg = currentStyle.backgroundColor || '#0c0c0c';
        currentStyle.color = prevBg;
        currentStyle.backgroundColor = prevColor;
      } else if (code === 9) {
        // Strikethrough
        currentStyle.textDecoration = 'line-through';
      } else if (code >= 30 && code <= 37) {
        // Standard foreground (30-37)
        currentStyle.color = ANSI_16_COLORS[code - 30];
      } else if (code === 38) {
        // Extended foreground color
        if (params[i + 1] === 5 && params[i + 2] !== undefined) {
          // 256-color mode: \x1b[38;5;<n>m
          currentStyle.color = get256Color(params[i + 2]);
          i += 2;
        } else if (params[i + 1] === 2 && params[i + 4] !== undefined) {
          // True color mode: \x1b[38;2;<r>;<g>;<b>m
          currentStyle.color = `rgb(${params[i + 2]}, ${params[i + 3]}, ${params[i + 4]})`;
          i += 4;
        }
      } else if (code === 39) {
        // Default foreground
        delete currentStyle.color;
      } else if (code >= 40 && code <= 47) {
        // Standard background (40-47)
        currentStyle.backgroundColor = ANSI_16_COLORS[code - 40];
      } else if (code === 48) {
        // Extended background color
        if (params[i + 1] === 5 && params[i + 2] !== undefined) {
          // 256-color mode: \x1b[48;5;<n>m
          currentStyle.backgroundColor = get256Color(params[i + 2]);
          i += 2;
        } else if (params[i + 1] === 2 && params[i + 4] !== undefined) {
          // True color mode: \x1b[48;2;<r>;<g>;<b>m
          currentStyle.backgroundColor = `rgb(${params[i + 2]}, ${params[i + 3]}, ${params[i + 4]})`;
          i += 4;
        }
      } else if (code === 49) {
        // Default background
        delete currentStyle.backgroundColor;
      } else if (code >= 90 && code <= 97) {
        // Bright foreground (90-97)
        currentStyle.color = ANSI_16_COLORS[code - 90 + 8];
      } else if (code >= 100 && code <= 107) {
        // Bright background (100-107)
        currentStyle.backgroundColor = ANSI_16_COLORS[code - 100 + 8];
      }
      i++;
    }

    lastIndex = regex.lastIndex;
  }

  // Add remaining text
  if (lastIndex < text.length) {
    segments.push({
      text: text.slice(lastIndex),
      style: { ...currentStyle },
    });
  }

  return segments;
}

// ═══════════════════════════════════════════════════════════════════════════
// Styles
// ═══════════════════════════════════════════════════════════════════════════

const containerStyle: React.CSSProperties = {
  width: '100%',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  background: '#0c0c0c',
  color: '#e0e0e0',
  fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
  fontSize: '13px',
  lineHeight: '1.5',
};

const toolbarStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  padding: '6px 12px',
  borderBottom: '1px solid #222',
  background: '#0a0a0a',
};

const toolbarButtonStyle = (isActive?: boolean): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '28px',
  height: '28px',
  background: isActive ? 'rgba(212, 168, 75, 0.15)' : 'transparent',
  border: `1px solid ${isActive ? '#d4a84b' : '#333'}`,
  borderRadius: '4px',
  color: isActive ? '#d4a84b' : '#666',
  cursor: 'pointer',
  transition: 'all 0.15s ease',
});

const searchContainerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  flex: 1,
  maxWidth: '300px',
  marginLeft: 'auto',
};

const searchInputStyle: React.CSSProperties = {
  flex: 1,
  padding: '4px 8px',
  background: '#1a1a1a',
  border: '1px solid #333',
  borderRadius: '4px',
  color: '#e0e0e0',
  fontSize: '12px',
  outline: 'none',
  fontFamily: 'inherit',
};

const searchResultsStyle: React.CSSProperties = {
  fontSize: '11px',
  color: '#666',
  whiteSpace: 'nowrap',
};

const outputStyle = (wrap: boolean): React.CSSProperties => ({
  flex: 1,
  overflowY: 'auto',
  overflowX: wrap ? 'hidden' : 'auto',
  padding: '12px 16px',
  whiteSpace: wrap ? 'pre-wrap' : 'pre',
  wordBreak: wrap ? 'break-word' : 'normal',
  userSelect: 'text',
  cursor: 'text',
});

const lineStyle: React.CSSProperties = {
  display: 'block',
  minHeight: '1.5em',
};

const highlightStyle: React.CSSProperties = {
  background: 'rgba(212, 168, 75, 0.4)',
  borderRadius: '2px',
  padding: '0 1px',
};

const currentHighlightStyle: React.CSSProperties = {
  ...highlightStyle,
  background: 'rgba(212, 168, 75, 0.8)',
  outline: '1px solid #d4a84b',
};

const inputContainerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  padding: '8px 16px',
  borderTop: '1px solid #333',
  background: '#0a0a0a',
  gap: '8px',
};

const promptStyle: React.CSSProperties = {
  color: '#d4a84b',
  fontWeight: 500,
};

const inputStyle: React.CSSProperties = {
  flex: 1,
  background: 'transparent',
  border: 'none',
  outline: 'none',
  color: '#e0e0e0',
  fontFamily: 'inherit',
  fontSize: 'inherit',
  padding: 0,
  caretColor: '#d4a84b',
};

const statusBarStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '4px 16px',
  background: '#111',
  borderTop: '1px solid #222',
  fontSize: '11px',
  color: '#666',
};

const copyToastStyle: React.CSSProperties = {
  position: 'absolute',
  top: '12px',
  right: '12px',
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  padding: '8px 12px',
  background: 'rgba(46, 204, 113, 0.9)',
  borderRadius: '4px',
  color: '#fff',
  fontSize: '12px',
  fontWeight: 500,
  animation: 'fadeInOut 2s ease-in-out',
};

// ═══════════════════════════════════════════════════════════════════════════
// Component
// ═══════════════════════════════════════════════════════════════════════════

interface TerminalLine {
  id: string;
  content: string;
  type: 'stdout' | 'stderr' | 'command';
  timestamp: number;
}

interface TerminalProps {
  windowId: string;
}

function Terminal({ windowId }: TerminalProps) {
  const [lines, setLines] = useState<TerminalLine[]>([
    {
      id: '0',
      content: 'Workcell Terminal v1.0.0\n',
      type: 'stdout',
      timestamp: Date.now(),
    },
    {
      id: '1',
      content: 'Connected to workcell. Agent output will appear here.\n',
      type: 'stdout',
      timestamp: Date.now(),
    },
  ]);
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [wrapLines, setWrapLines] = useState(true);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ lineId: string; index: number }[]>([]);
  const [currentSearchIndex, setCurrentSearchIndex] = useState(0);
  const [showCopyToast, setShowCopyToast] = useState(false);

  const outputRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Subscribe to terminal output
  useEffect(() => {
    const unsubscribe = onTerminalOutput((output: TerminalOutput) => {
      setLines((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          content: output.content,
          type: output.type,
          timestamp: output.timestamp,
        },
      ]);
    });
    return unsubscribe;
  }, []);

  // Auto-scroll to bottom
  useEffect(() => {
    if (outputRef.current && !searchQuery) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [lines, searchQuery]);

  // Handle search
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setCurrentSearchIndex(0);
      return;
    }

    const query = searchQuery.toLowerCase();
    const results: { lineId: string; index: number }[] = [];

    lines.forEach((line) => {
      // Strip ANSI codes for search
      const plainText = line.content.replace(/\x1b\[[0-9;]*m/g, '').toLowerCase();
      let idx = 0;
      let pos = plainText.indexOf(query, idx);
      while (pos !== -1) {
        results.push({ lineId: line.id, index: pos });
        idx = pos + 1;
        pos = plainText.indexOf(query, idx);
      }
    });

    setSearchResults(results);
    setCurrentSearchIndex(results.length > 0 ? 0 : -1);
  }, [searchQuery, lines]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Cmd+F to open search
      if ((e.metaKey || e.ctrlKey) && e.key === 'f') {
        e.preventDefault();
        setShowSearch(true);
        setTimeout(() => searchInputRef.current?.focus(), 0);
      }
      // Escape to close search
      if (e.key === 'Escape' && showSearch) {
        setShowSearch(false);
        setSearchQuery('');
        inputRef.current?.focus();
      }
      // Cmd+C to copy selection
      if ((e.metaKey || e.ctrlKey) && e.key === 'c') {
        const selection = window.getSelection()?.toString();
        if (selection) {
          navigator.clipboard.writeText(selection);
          setShowCopyToast(true);
          setTimeout(() => setShowCopyToast(false), 2000);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showSearch]);

  // Navigate search results
  const navigateSearch = useCallback(
    (direction: 'next' | 'prev') => {
      if (searchResults.length === 0) return;
      let newIndex = currentSearchIndex;
      if (direction === 'next') {
        newIndex = (currentSearchIndex + 1) % searchResults.length;
      } else {
        newIndex = currentSearchIndex === 0 ? searchResults.length - 1 : currentSearchIndex - 1;
      }
      setCurrentSearchIndex(newIndex);

      // Scroll to result
      const result = searchResults[newIndex];
      const lineEl = outputRef.current?.querySelector(`[data-line-id="${result.lineId}"]`);
      lineEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    },
    [searchResults, currentSearchIndex]
  );

  // Handle search input key events
  const handleSearchKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        navigateSearch(e.shiftKey ? 'prev' : 'next');
      }
    },
    [navigateSearch]
  );

  // Handle input submission
  const handleSubmit = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && input.trim()) {
        // Add command to output
        setLines((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            content: `$ ${input}\n`,
            type: 'command',
            timestamp: Date.now(),
          },
        ]);
        // Add to history
        setHistory((prev) => [...prev.filter((h) => h !== input), input]);
        setHistoryIndex(-1);
        // TODO: Send to IPC for execution
        setInput('');
      }
      // History navigation
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (history.length === 0) return;
        const newIndex = historyIndex < history.length - 1 ? historyIndex + 1 : historyIndex;
        setHistoryIndex(newIndex);
        setInput(history[history.length - 1 - newIndex] || '');
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (historyIndex <= 0) {
          setHistoryIndex(-1);
          setInput('');
        } else {
          const newIndex = historyIndex - 1;
          setHistoryIndex(newIndex);
          setInput(history[history.length - 1 - newIndex] || '');
        }
      }
    },
    [input, history, historyIndex]
  );

  // Focus input on click
  const handleContainerClick = useCallback((e: React.MouseEvent) => {
    // Don't steal focus from search or if text is selected
    if (window.getSelection()?.toString()) return;
    if ((e.target as HTMLElement).closest('[data-search]')) return;
    inputRef.current?.focus();
  }, []);

  // Render line with ANSI parsing and search highlighting
  const renderLine = useCallback(
    (line: TerminalLine) => {
      const segments = parseANSI(line.content);

      // If searching, highlight matches
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        return (
          <span key={line.id} style={lineStyle} data-line-id={line.id}>
            {segments.map((segment, segIdx) => {
              const text = segment.text;
              const lowerText = text.toLowerCase();
              const parts: React.ReactNode[] = [];
              let lastIdx = 0;
              let matchIdx = lowerText.indexOf(query, lastIdx);

              while (matchIdx !== -1) {
                // Text before match
                if (matchIdx > lastIdx) {
                  parts.push(
                    <span key={`${segIdx}-${lastIdx}`} style={segment.style}>
                      {text.slice(lastIdx, matchIdx)}
                    </span>
                  );
                }
                // Check if this is the current search result
                const isCurrentResult = searchResults[currentSearchIndex]?.lineId === line.id;
                // Highlighted match
                parts.push(
                  <span
                    key={`${segIdx}-hl-${matchIdx}`}
                    style={{ ...segment.style, ...(isCurrentResult ? currentHighlightStyle : highlightStyle) }}
                  >
                    {text.slice(matchIdx, matchIdx + query.length)}
                  </span>
                );
                lastIdx = matchIdx + query.length;
                matchIdx = lowerText.indexOf(query, lastIdx);
              }
              // Remaining text
              if (lastIdx < text.length) {
                parts.push(
                  <span key={`${segIdx}-${lastIdx}-end`} style={segment.style}>
                    {text.slice(lastIdx)}
                  </span>
                );
              }
              return parts;
            })}
          </span>
        );
      }

      return (
        <span key={line.id} style={lineStyle} data-line-id={line.id}>
          {segments.map((segment, i) => (
            <span key={i} style={segment.style}>
              {segment.text}
            </span>
          ))}
        </span>
      );
    },
    [searchQuery, searchResults, currentSearchIndex]
  );

  // Calculate total characters
  const totalChars = useMemo(() => {
    return lines.reduce((sum, line) => sum + line.content.length, 0);
  }, [lines]);

  return (
    <div style={{ ...containerStyle, position: 'relative' }} onClick={handleContainerClick}>
      {/* Toolbar */}
      <div style={toolbarStyle}>
        <button
          style={toolbarButtonStyle(wrapLines)}
          onClick={() => setWrapLines((w) => !w)}
          title={wrapLines ? 'Disable line wrap' : 'Enable line wrap'}
        >
          {wrapLines ? <WrapText size={14} /> : <AlignLeft size={14} />}
        </button>

        {/* Search */}
        <div style={searchContainerStyle} data-search>
          {showSearch ? (
            <>
              <Search size={14} color="#666" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                style={searchInputStyle}
                placeholder="Search..."
                autoFocus
              />
              {searchResults.length > 0 && (
                <span style={searchResultsStyle}>
                  {currentSearchIndex + 1} of {searchResults.length}
                </span>
              )}
              <button
                style={{ ...toolbarButtonStyle(), width: '24px', height: '24px' }}
                onClick={() => {
                  setShowSearch(false);
                  setSearchQuery('');
                }}
              >
                <X size={12} />
              </button>
            </>
          ) : (
            <button
              style={toolbarButtonStyle()}
              onClick={() => setShowSearch(true)}
              title="Search (Cmd+F)"
            >
              <Search size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Copy toast */}
      {showCopyToast && (
        <div style={copyToastStyle}>
          <Check size={14} />
          Copied to clipboard
        </div>
      )}

      {/* Output area */}
      <div ref={outputRef} style={outputStyle(wrapLines)}>
        {lines.map(renderLine)}
      </div>

      {/* Input line */}
      <div style={inputContainerStyle}>
        <span style={promptStyle}>$</span>
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleSubmit}
          style={inputStyle}
          placeholder="Enter command..."
          autoFocus
        />
      </div>

      {/* Status bar */}
      <div style={statusBarStyle}>
        <span>Lines: {lines.length}</span>
        <span>{wrapLines ? 'Wrap' : 'No wrap'}</span>
        <span>{formatBytes(totalChars)}</span>
        <span>UTF-8</span>
      </div>

      {/* CSS Animation for toast */}
      <style>{`
        @keyframes fadeInOut {
          0% { opacity: 0; transform: translateY(-10px); }
          15% { opacity: 1; transform: translateY(0); }
          85% { opacity: 1; transform: translateY(0); }
          100% { opacity: 0; transform: translateY(-10px); }
        }
      `}</style>
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default Terminal;
