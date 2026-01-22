/**
 * Terminal App - Live agent command output with ANSI color support.
 *
 * Displays real-time terminal output from the workcell.
 * Supports ANSI escape codes for colored output.
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { type TerminalOutput, onTerminalOutput } from '../ipc';

// ═══════════════════════════════════════════════════════════════════════════
// ANSI Parser (simplified)
// ═══════════════════════════════════════════════════════════════════════════

interface ParsedSegment {
  text: string;
  style: React.CSSProperties;
}

const ANSI_COLORS: Record<number, string> = {
  30: '#1a1a1a', // Black
  31: '#e74c3c', // Red
  32: '#2ecc71', // Green
  33: '#f39c12', // Yellow
  34: '#3498db', // Blue
  35: '#9b59b6', // Magenta
  36: '#1abc9c', // Cyan
  37: '#ecf0f1', // White
  90: '#666666', // Bright Black
  91: '#ff6b6b', // Bright Red
  92: '#4cd964', // Bright Green
  93: '#ffd93d', // Bright Yellow
  94: '#5dade2', // Bright Blue
  95: '#c39bd3', // Bright Magenta
  96: '#48c9b0', // Bright Cyan
  97: '#ffffff', // Bright White
};

function parseANSI(text: string): ParsedSegment[] {
  const segments: ParsedSegment[] = [];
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
    const codes = match[1].split(';').map(Number);
    for (const code of codes) {
      if (code === 0) {
        // Reset
        currentStyle = {};
      } else if (code === 1) {
        // Bold
        currentStyle.fontWeight = 'bold';
      } else if (code === 3) {
        // Italic
        currentStyle.fontStyle = 'italic';
      } else if (code === 4) {
        // Underline
        currentStyle.textDecoration = 'underline';
      } else if (code >= 30 && code <= 37) {
        // Foreground color
        currentStyle.color = ANSI_COLORS[code];
      } else if (code >= 90 && code <= 97) {
        // Bright foreground color
        currentStyle.color = ANSI_COLORS[code];
      } else if (code >= 40 && code <= 47) {
        // Background color
        currentStyle.backgroundColor = ANSI_COLORS[code - 10];
      }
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

const outputStyle: React.CSSProperties = {
  flex: 1,
  overflowY: 'auto',
  padding: '12px 16px',
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
};

const lineStyle: React.CSSProperties = {
  display: 'block',
  minHeight: '1.5em',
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

export function Terminal({ windowId }: TerminalProps) {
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
  const outputRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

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
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [lines]);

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
        // TODO: Send to IPC for execution
        setInput('');
      }
    },
    [input]
  );

  // Focus input on click
  const handleContainerClick = useCallback(() => {
    inputRef.current?.focus();
  }, []);

  // Render line with ANSI parsing
  const renderLine = useCallback((line: TerminalLine) => {
    const segments = parseANSI(line.content);
    return (
      <span key={line.id} style={lineStyle}>
        {segments.map((segment, i) => (
          <span key={i} style={segment.style}>
            {segment.text}
          </span>
        ))}
      </span>
    );
  }, []);

  return (
    <div style={containerStyle} onClick={handleContainerClick}>
      {/* Output area */}
      <div ref={outputRef} style={outputStyle}>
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
        <span>UTF-8</span>
      </div>
    </div>
  );
}
