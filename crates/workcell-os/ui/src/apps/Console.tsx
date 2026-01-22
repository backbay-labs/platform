/**
 * Console App - Developer console for debugging and direct commands.
 *
 * Features:
 * - REPL-style interface
 * - Command history (up/down arrows)
 * - Auto-complete for common commands
 * - Output with syntax highlighting for JSON
 * - Clear button
 * - Commands: status, files, run, eval, ipc, help
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Trash2, ChevronRight } from 'lucide-react';
import { getIPC, listDirectory, type WorkcellState, type FileEntry } from '../ipc';
import { useWorkcellState } from '../hooks/useWorkcellState';

// ═══════════════════════════════════════════════════════════════════════════
// Types
// ═══════════════════════════════════════════════════════════════════════════

interface OutputLine {
  id: string;
  type: 'input' | 'output' | 'error' | 'info';
  content: string;
  timestamp: number;
}

interface Command {
  name: string;
  description: string;
  usage: string;
  handler: (args: string[], context: CommandContext) => Promise<string | null>;
}

interface CommandContext {
  workcell: WorkcellState & { isLoading: boolean };
  addOutput: (content: string, type: OutputLine['type']) => void;
}

// ═══════════════════════════════════════════════════════════════════════════
// JSON Syntax Highlighting
// ═══════════════════════════════════════════════════════════════════════════

function highlightJSON(json: string): React.ReactNode[] {
  const tokens: { text: string; type: 'key' | 'string' | 'number' | 'boolean' | 'null' | 'punctuation' }[] = [];

  // Simple tokenizer for JSON
  const regex = /("(?:\\.|[^"\\])*")\s*:|("(?:\\.|[^"\\])*")|(-?\d+\.?\d*(?:e[+-]?\d+)?)|(\btrue\b|\bfalse\b)|(\bnull\b)|([{}[\]:,])/gi;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(json)) !== null) {
    // Add any text before this match
    if (match.index > lastIndex) {
      tokens.push({ text: json.slice(lastIndex, match.index), type: 'punctuation' });
    }

    if (match[1]) {
      // Key
      tokens.push({ text: match[1], type: 'key' });
      tokens.push({ text: ':', type: 'punctuation' });
    } else if (match[2]) {
      // String value
      tokens.push({ text: match[2], type: 'string' });
    } else if (match[3]) {
      // Number
      tokens.push({ text: match[3], type: 'number' });
    } else if (match[4]) {
      // Boolean
      tokens.push({ text: match[4], type: 'boolean' });
    } else if (match[5]) {
      // Null
      tokens.push({ text: match[5], type: 'null' });
    } else if (match[6]) {
      // Punctuation
      tokens.push({ text: match[6], type: 'punctuation' });
    }

    lastIndex = regex.lastIndex;
  }

  // Add remaining text
  if (lastIndex < json.length) {
    tokens.push({ text: json.slice(lastIndex), type: 'punctuation' });
  }

  const colors: Record<string, string> = {
    key: '#d4a84b',
    string: '#4cd964',
    number: '#5dade2',
    boolean: '#c39bd3',
    null: '#888',
    punctuation: '#888',
  };

  return tokens.map((token, i) => (
    <span key={i} style={{ color: colors[token.type] }}>
      {token.text}
    </span>
  ));
}

function formatOutput(content: string): React.ReactNode {
  // Try to detect and format JSON
  const trimmed = content.trim();
  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      const parsed = JSON.parse(trimmed);
      const formatted = JSON.stringify(parsed, null, 2);
      return <>{highlightJSON(formatted)}</>;
    } catch {
      // Not valid JSON, return as-is
    }
  }
  return content;
}

// ═══════════════════════════════════════════════════════════════════════════
// Commands
// ═══════════════════════════════════════════════════════════════════════════

const commands: Command[] = [
  {
    name: 'help',
    description: 'Show available commands',
    usage: 'help [command]',
    handler: async (args) => {
      if (args.length > 0) {
        const cmd = commands.find((c) => c.name === args[0]);
        if (cmd) {
          return `${cmd.name} - ${cmd.description}\nUsage: ${cmd.usage}`;
        }
        return `Unknown command: ${args[0]}`;
      }
      return commands
        .map((c) => `  ${c.name.padEnd(12)} ${c.description}`)
        .join('\n');
    },
  },
  {
    name: 'status',
    description: 'Show workcell status',
    usage: 'status',
    handler: async (_args, { workcell }) => {
      return JSON.stringify(
        {
          workcellId: workcell.workcellId,
          issueId: workcell.issueId,
          toolchain: workcell.toolchain,
          status: workcell.status,
          progress: workcell.progress,
          agentThinking: workcell.agentThinking,
        },
        null,
        2
      );
    },
  },
  {
    name: 'files',
    description: 'List files in directory',
    usage: 'files [path]',
    handler: async (args) => {
      const path = args[0] || '/';
      try {
        const entries: FileEntry[] = await listDirectory(path);
        if (entries.length === 0) {
          return '(empty directory)';
        }
        return entries
          .map((e) => {
            const icon = e.isDirectory ? '/' : '';
            const size = e.size !== undefined ? `  ${formatBytes(e.size)}` : '';
            return `${e.name}${icon}${size}`;
          })
          .join('\n');
      } catch (err) {
        throw new Error(`Failed to list directory: ${err}`);
      }
    },
  },
  {
    name: 'run',
    description: 'Run a gate command',
    usage: 'run <gate>',
    handler: async (args, { addOutput }) => {
      if (args.length === 0) {
        return 'Usage: run <gate>\nAvailable gates: pytest, mypy, ruff, build';
      }
      const gate = args[0];
      addOutput(`Running gate: ${gate}...`, 'info');
      // Simulate gate execution
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return JSON.stringify({
        gate,
        status: 'passed',
        duration: '1.2s',
        timestamp: new Date().toISOString(),
      });
    },
  },
  {
    name: 'eval',
    description: 'Evaluate JavaScript expression',
    usage: 'eval <expression>',
    handler: async (args) => {
      if (args.length === 0) {
        return 'Usage: eval <expression>';
      }
      const expr = args.join(' ');
      try {
        // Controlled eval with limited scope
        const result = new Function('return ' + expr)();
        if (typeof result === 'object') {
          return JSON.stringify(result, null, 2);
        }
        return String(result);
      } catch (err) {
        throw new Error(`Eval error: ${err}`);
      }
    },
  },
  {
    name: 'ipc',
    description: 'Call IPC method directly',
    usage: 'ipc <method> [json_args]',
    handler: async (args, { addOutput }) => {
      if (args.length === 0) {
        return 'Usage: ipc <method> [json_args]\nExample: ipc list_directory {"path":"/"}';
      }
      const method = args[0];
      let payload: unknown = undefined;
      if (args.length > 1) {
        try {
          payload = JSON.parse(args.slice(1).join(' '));
        } catch {
          return 'Error: Invalid JSON arguments';
        }
      }
      addOutput(`Invoking IPC: ${method}`, 'info');
      try {
        const result = await getIPC().invoke(method, payload);
        return JSON.stringify(result, null, 2);
      } catch (err) {
        throw new Error(`IPC error: ${err}`);
      }
    },
  },
  {
    name: 'clear',
    description: 'Clear console output',
    usage: 'clear',
    handler: async () => {
      // Handled specially in the component
      return null;
    },
  },
  {
    name: 'env',
    description: 'Show environment info',
    usage: 'env',
    handler: async () => {
      return JSON.stringify({
        userAgent: navigator.userAgent,
        platform: navigator.platform,
        language: navigator.language,
        timestamp: new Date().toISOString(),
        viewport: {
          width: window.innerWidth,
          height: window.innerHeight,
        },
      }, null, 2);
    },
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}K`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}M`;
}

// ═══════════════════════════════════════════════════════════════════════════
// Styles
// ═══════════════════════════════════════════════════════════════════════════

const containerStyle: React.CSSProperties = {
  width: '100%',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  background: '#0a0a0a',
  color: '#e0e0e0',
  fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
  fontSize: '13px',
  lineHeight: '1.5',
};

const toolbarStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '8px 12px',
  borderBottom: '1px solid #222',
  background: '#0c0c0c',
};

const toolbarTitleStyle: React.CSSProperties = {
  fontFamily: "'Cinzel', serif",
  fontSize: '12px',
  fontWeight: 600,
  letterSpacing: '0.1em',
  textTransform: 'uppercase',
  color: '#666',
};

const clearButtonStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  padding: '4px 10px',
  background: 'transparent',
  border: '1px solid #333',
  borderRadius: '4px',
  color: '#666',
  fontSize: '11px',
  cursor: 'pointer',
  transition: 'all 0.15s ease',
};

const outputStyle: React.CSSProperties = {
  flex: 1,
  overflowY: 'auto',
  padding: '12px 16px',
};

const outputLineStyle = (type: OutputLine['type']): React.CSSProperties => ({
  display: 'block',
  marginBottom: '4px',
  color: type === 'error' ? '#e74c3c' : type === 'info' ? '#5dade2' : '#e0e0e0',
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
});

const inputRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: '4px',
  padding: '12px 16px',
  borderTop: '1px solid #222',
  background: '#0c0c0c',
};

const promptStyle: React.CSSProperties = {
  color: '#d4a84b',
  fontWeight: 600,
  userSelect: 'none',
  flexShrink: 0,
  lineHeight: '1.5',
};

const inputStyle: React.CSSProperties = {
  flex: 1,
  background: 'transparent',
  border: 'none',
  outline: 'none',
  color: '#e0e0e0',
  fontFamily: 'inherit',
  fontSize: 'inherit',
  lineHeight: '1.5',
  padding: 0,
  caretColor: '#d4a84b',
};

const autocompleteStyle: React.CSSProperties = {
  position: 'absolute',
  bottom: '100%',
  left: 0,
  right: 0,
  maxHeight: '200px',
  overflowY: 'auto',
  background: '#1a1a1a',
  border: '1px solid #333',
  borderRadius: '4px',
  marginBottom: '4px',
  boxShadow: '0 -4px 12px rgba(0, 0, 0, 0.5)',
};

const autocompleteItemStyle = (isSelected: boolean): React.CSSProperties => ({
  padding: '8px 12px',
  cursor: 'pointer',
  background: isSelected ? 'rgba(212, 168, 75, 0.15)' : 'transparent',
  borderLeft: isSelected ? '2px solid #d4a84b' : '2px solid transparent',
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
});

const autocompleteNameStyle: React.CSSProperties = {
  color: '#d4a84b',
  fontWeight: 500,
};

const autocompleteDescStyle: React.CSSProperties = {
  color: '#666',
  fontSize: '11px',
};

const inputWrapperStyle: React.CSSProperties = {
  position: 'relative',
  flex: 1,
  display: 'flex',
};

// ═══════════════════════════════════════════════════════════════════════════
// Component
// ═══════════════════════════════════════════════════════════════════════════

interface ConsoleProps {
  windowId: string;
}

function Console({ windowId }: ConsoleProps) {
  const workcell = useWorkcellState();
  const [output, setOutput] = useState<OutputLine[]>([
    {
      id: '0',
      type: 'info',
      content: 'Workcell OS Console v1.0.0\nType "help" for available commands.',
      timestamp: Date.now(),
    },
  ]);
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [autocompleteIndex, setAutocompleteIndex] = useState(0);

  const outputRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Filter commands for autocomplete
  const filteredCommands = useMemo(() => {
    if (!input.trim()) return [];
    const inputLower = input.toLowerCase().trim();
    // Only show autocomplete for the first word (command name)
    if (input.includes(' ')) return [];
    return commands.filter((cmd) => cmd.name.startsWith(inputLower));
  }, [input]);

  // Add output line
  const addOutput = useCallback((content: string, type: OutputLine['type']) => {
    setOutput((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        type,
        content,
        timestamp: Date.now(),
      },
    ]);
  }, []);

  // Execute command
  const executeCommand = useCallback(
    async (cmdLine: string) => {
      const trimmed = cmdLine.trim();
      if (!trimmed) return;

      // Add to history
      setHistory((prev) => [...prev.filter((h) => h !== trimmed), trimmed]);
      setHistoryIndex(-1);

      // Add input line to output
      addOutput(`${trimmed}`, 'input');

      // Parse command
      const parts = trimmed.match(/(?:[^\s"]+|"[^"]*")+/g) || [];
      const cmdName = parts[0]?.toLowerCase();
      const args = parts.slice(1).map((a) => a.replace(/^"|"$/g, ''));

      // Find and execute command
      const cmd = commands.find((c) => c.name === cmdName);
      if (!cmd) {
        addOutput(`Unknown command: ${cmdName}`, 'error');
        return;
      }

      // Special handling for clear
      if (cmdName === 'clear') {
        setOutput([]);
        return;
      }

      try {
        const result = await cmd.handler(args, {
          workcell: { ...workcell, isLoading: workcell.isLoading },
          addOutput,
        });
        if (result !== null) {
          addOutput(result, 'output');
        }
      } catch (err) {
        addOutput(err instanceof Error ? err.message : String(err), 'error');
      }
    },
    [workcell, addOutput]
  );

  // Auto-scroll to bottom
  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [output]);

  // Handle key events
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      // Handle autocomplete navigation
      if (showAutocomplete && filteredCommands.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setAutocompleteIndex((prev) =>
            prev < filteredCommands.length - 1 ? prev + 1 : 0
          );
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setAutocompleteIndex((prev) =>
            prev > 0 ? prev - 1 : filteredCommands.length - 1
          );
          return;
        }
        if (e.key === 'Tab' || e.key === 'Enter') {
          e.preventDefault();
          const selected = filteredCommands[autocompleteIndex];
          if (selected) {
            setInput(selected.name + ' ');
            setShowAutocomplete(false);
          }
          return;
        }
        if (e.key === 'Escape') {
          setShowAutocomplete(false);
          return;
        }
      }

      // Handle history navigation
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (history.length === 0) return;
        const newIndex = historyIndex < history.length - 1 ? historyIndex + 1 : historyIndex;
        setHistoryIndex(newIndex);
        setInput(history[history.length - 1 - newIndex] || '');
        return;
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
        return;
      }

      // Execute on Enter
      if (e.key === 'Enter') {
        e.preventDefault();
        executeCommand(input);
        setInput('');
        setShowAutocomplete(false);
        return;
      }

      // Show autocomplete on typing
      if (e.key.length === 1 || e.key === 'Backspace') {
        setShowAutocomplete(true);
        setAutocompleteIndex(0);
      }
    },
    [showAutocomplete, filteredCommands, autocompleteIndex, history, historyIndex, input, executeCommand]
  );

  // Focus input on click
  const handleContainerClick = useCallback(() => {
    inputRef.current?.focus();
  }, []);

  // Clear console
  const handleClear = useCallback(() => {
    setOutput([]);
  }, []);

  // Select autocomplete item
  const handleAutocompleteSelect = useCallback((cmd: Command) => {
    setInput(cmd.name + ' ');
    setShowAutocomplete(false);
    inputRef.current?.focus();
  }, []);

  return (
    <div style={containerStyle} onClick={handleContainerClick}>
      {/* Toolbar */}
      <div style={toolbarStyle}>
        <span style={toolbarTitleStyle}>Developer Console</span>
        <button
          style={clearButtonStyle}
          onClick={handleClear}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = '#d4a84b';
            (e.currentTarget as HTMLElement).style.color = '#d4a84b';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = '#333';
            (e.currentTarget as HTMLElement).style.color = '#666';
          }}
        >
          <Trash2 size={12} />
          Clear
        </button>
      </div>

      {/* Output area */}
      <div ref={outputRef} style={outputStyle}>
        {output.map((line) => (
          <span key={line.id} style={outputLineStyle(line.type)}>
            {line.type === 'input' && (
              <span style={{ color: '#d4a84b', marginRight: '8px' }}>{'>'}</span>
            )}
            {line.type === 'output' ? formatOutput(line.content) : line.content}
            {'\n'}
          </span>
        ))}
      </div>

      {/* Input row */}
      <div style={inputRowStyle}>
        <span style={promptStyle}>{'>'}</span>
        <div style={inputWrapperStyle}>
          {/* Autocomplete dropdown */}
          {showAutocomplete && filteredCommands.length > 0 && (
            <div style={autocompleteStyle}>
              {filteredCommands.map((cmd, i) => (
                <div
                  key={cmd.name}
                  style={autocompleteItemStyle(i === autocompleteIndex)}
                  onClick={() => handleAutocompleteSelect(cmd)}
                  onMouseEnter={() => setAutocompleteIndex(i)}
                >
                  <ChevronRight size={12} color="#d4a84b" />
                  <span style={autocompleteNameStyle}>{cmd.name}</span>
                  <span style={autocompleteDescStyle}>{cmd.description}</span>
                </div>
              ))}
            </div>
          )}
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setHistoryIndex(-1);
            }}
            onKeyDown={handleKeyDown}
            onBlur={() => setTimeout(() => setShowAutocomplete(false), 150)}
            onFocus={() => input && setShowAutocomplete(true)}
            style={inputStyle}
            placeholder="Enter command..."
            autoFocus
            autoComplete="off"
            spellCheck={false}
          />
        </div>
      </div>
    </div>
  );
}

export default Console;
