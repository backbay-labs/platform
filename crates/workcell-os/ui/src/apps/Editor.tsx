/**
 * Editor App - Code editor for viewing/editing files in the workcell.
 *
 * Features:
 * - Syntax highlighting (lightweight prism-inspired)
 * - Line numbers with current line highlight
 * - File tabs for multiple open files
 * - Save functionality (Cmd+S triggers IPC save)
 * - Unsaved changes indicator (dot in title)
 * - Minimap for navigation
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  X,
  Save,
  FileCode,
  Circle,
  ChevronDown,
  Search,
  Replace,
} from 'lucide-react';
import { readFile, getIPC } from '../ipc';

// ===============================================================================
// Syntax Highlighting
// ===============================================================================

interface HighlightToken {
  text: string;
  type: 'keyword' | 'string' | 'number' | 'comment' | 'function' | 'operator' | 'type' | 'plain';
}

const TOKEN_COLORS: Record<HighlightToken['type'], string> = {
  keyword: '#c586c0',
  string: '#ce9178',
  number: '#b5cea8',
  comment: '#6a9955',
  function: '#dcdcaa',
  operator: '#d4d4d4',
  type: '#4ec9b0',
  plain: '#d4d4d4',
};

// Language keywords for highlighting
const KEYWORDS = new Set([
  // JavaScript/TypeScript
  'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do',
  'switch', 'case', 'break', 'continue', 'default', 'try', 'catch', 'finally',
  'throw', 'new', 'delete', 'typeof', 'instanceof', 'in', 'of', 'class', 'extends',
  'super', 'this', 'static', 'get', 'set', 'async', 'await', 'yield', 'import',
  'export', 'from', 'as', 'default', 'null', 'undefined', 'true', 'false',
  // Rust
  'fn', 'let', 'mut', 'const', 'static', 'struct', 'enum', 'impl', 'trait', 'pub',
  'mod', 'use', 'crate', 'self', 'super', 'match', 'loop', 'move', 'ref', 'where',
  // Python
  'def', 'class', 'if', 'elif', 'else', 'for', 'while', 'try', 'except', 'finally',
  'with', 'as', 'import', 'from', 'pass', 'return', 'yield', 'raise', 'global',
  'nonlocal', 'lambda', 'and', 'or', 'not', 'is', 'in', 'True', 'False', 'None',
]);

const TYPE_KEYWORDS = new Set([
  // TypeScript types
  'string', 'number', 'boolean', 'void', 'any', 'never', 'unknown', 'object',
  'interface', 'type', 'enum', 'namespace', 'declare', 'abstract', 'readonly',
  // Rust types
  'i8', 'i16', 'i32', 'i64', 'i128', 'isize', 'u8', 'u16', 'u32', 'u64', 'u128',
  'usize', 'f32', 'f64', 'bool', 'char', 'str', 'String', 'Vec', 'Option', 'Result',
  'Box', 'Rc', 'Arc', 'Self',
  // Python types
  'int', 'float', 'str', 'bool', 'list', 'dict', 'set', 'tuple', 'bytes',
]);

function tokenize(line: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  let remaining = line;
  let pos = 0;

  while (remaining.length > 0) {
    // Comment (// or #)
    const commentMatch = remaining.match(/^(\/\/.*|#.*)/);
    if (commentMatch) {
      tokens.push({ text: commentMatch[0], type: 'comment' });
      break;
    }

    // Multi-char operators
    const operatorMatch = remaining.match(/^(===|!==|==|!=|<=|>=|&&|\|\||=>|->|\+=|-=|\*=|\/=)/);
    if (operatorMatch) {
      tokens.push({ text: operatorMatch[0], type: 'operator' });
      remaining = remaining.slice(operatorMatch[0].length);
      continue;
    }

    // String literals (double or single quotes)
    const stringMatch = remaining.match(/^("[^"\\]*(?:\\.[^"\\]*)*"|'[^'\\]*(?:\\.[^'\\]*)*'|`[^`\\]*(?:\\.[^`\\]*)*`)/);
    if (stringMatch) {
      tokens.push({ text: stringMatch[0], type: 'string' });
      remaining = remaining.slice(stringMatch[0].length);
      continue;
    }

    // Numbers
    const numberMatch = remaining.match(/^(0x[0-9a-fA-F]+|0b[01]+|0o[0-7]+|\d+\.?\d*(?:e[+-]?\d+)?)/);
    if (numberMatch) {
      tokens.push({ text: numberMatch[0], type: 'number' });
      remaining = remaining.slice(numberMatch[0].length);
      continue;
    }

    // Identifiers (keywords, types, functions)
    const identMatch = remaining.match(/^([a-zA-Z_$][a-zA-Z0-9_$]*)/);
    if (identMatch) {
      const word = identMatch[0];
      let type: HighlightToken['type'] = 'plain';

      if (KEYWORDS.has(word)) {
        type = 'keyword';
      } else if (TYPE_KEYWORDS.has(word)) {
        type = 'type';
      } else if (remaining.slice(word.length).match(/^\s*\(/)) {
        type = 'function';
      }

      tokens.push({ text: word, type });
      remaining = remaining.slice(word.length);
      continue;
    }

    // Single character operators and punctuation
    const singleOp = remaining.match(/^([{}()\[\];:,.<>+\-*/%=!&|^~?@])/);
    if (singleOp) {
      tokens.push({ text: singleOp[0], type: 'operator' });
      remaining = remaining.slice(1);
      continue;
    }

    // Whitespace and other characters
    const other = remaining.match(/^(\s+|.)/);
    if (other) {
      tokens.push({ text: other[0], type: 'plain' });
      remaining = remaining.slice(other[0].length);
    }
  }

  return tokens;
}

// ===============================================================================
// Styles
// ===============================================================================

const containerStyle: React.CSSProperties = {
  width: '100%',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  background: '#1e1e1e',
  color: '#d4d4d4',
  fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
  fontSize: '13px',
};

const tabBarStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  background: '#252526',
  borderBottom: '1px solid #3c3c3c',
  minHeight: '35px',
  overflow: 'hidden',
};

const tabStyle = (isActive: boolean, hasUnsaved: boolean): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  padding: '6px 12px',
  paddingRight: '8px',
  background: isActive ? '#1e1e1e' : 'transparent',
  borderRight: '1px solid #3c3c3c',
  borderTop: isActive ? '1px solid #d4a84b' : '1px solid transparent',
  color: isActive ? '#fff' : '#888',
  cursor: 'pointer',
  fontSize: '12px',
  transition: 'all 0.1s ease',
  position: 'relative',
});

const tabCloseStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '16px',
  height: '16px',
  borderRadius: '3px',
  cursor: 'pointer',
  opacity: 0.5,
  transition: 'opacity 0.1s ease',
};

const toolbarStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '12px',
  padding: '4px 12px',
  background: '#252526',
  borderBottom: '1px solid #3c3c3c',
  fontSize: '12px',
};

const pathStyle: React.CSSProperties = {
  flex: 1,
  color: '#888',
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: '11px',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

const toolbarButtonStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '24px',
  height: '24px',
  background: 'transparent',
  border: 'none',
  borderRadius: '3px',
  color: '#888',
  cursor: 'pointer',
  transition: 'all 0.1s ease',
};

const editorAreaStyle: React.CSSProperties = {
  flex: 1,
  display: 'flex',
  overflow: 'hidden',
  position: 'relative',
};

const gutterStyle: React.CSSProperties = {
  width: '50px',
  background: '#1e1e1e',
  borderRight: '1px solid #3c3c3c',
  overflow: 'hidden',
  userSelect: 'none',
};

const lineNumberStyle = (isActive: boolean): React.CSSProperties => ({
  height: '20px',
  lineHeight: '20px',
  textAlign: 'right',
  paddingRight: '12px',
  color: isActive ? '#d4a84b' : '#5a5a5a',
  fontSize: '12px',
  background: isActive ? 'rgba(212, 168, 75, 0.08)' : 'transparent',
});

const codeAreaStyle: React.CSSProperties = {
  flex: 1,
  position: 'relative',
  overflow: 'auto',
};

const codeContainerStyle: React.CSSProperties = {
  position: 'relative',
  minHeight: '100%',
};

const textareaStyle: React.CSSProperties = {
  position: 'absolute',
  top: 0,
  left: 0,
  width: '100%',
  height: '100%',
  padding: '0 12px',
  background: 'transparent',
  border: 'none',
  outline: 'none',
  resize: 'none',
  color: 'transparent',
  caretColor: '#d4d4d4',
  fontFamily: 'inherit',
  fontSize: 'inherit',
  lineHeight: '20px',
  whiteSpace: 'pre',
  overflow: 'hidden',
  zIndex: 2,
};

const highlightLayerStyle: React.CSSProperties = {
  position: 'absolute',
  top: 0,
  left: 0,
  padding: '0 12px',
  pointerEvents: 'none',
  whiteSpace: 'pre',
  lineHeight: '20px',
  zIndex: 1,
};

const lineStyle = (isActive: boolean): React.CSSProperties => ({
  display: 'block',
  height: '20px',
  background: isActive ? 'rgba(212, 168, 75, 0.08)' : 'transparent',
  borderLeft: isActive ? '2px solid #d4a84b' : '2px solid transparent',
  marginLeft: '-2px',
  paddingLeft: '2px',
});

const statusBarStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '2px 12px',
  background: '#1e1e1e',
  borderTop: '1px solid #3c3c3c',
  fontSize: '11px',
  color: '#888',
};

const emptyStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  height: '100%',
  color: '#666',
  gap: '12px',
};

// ===============================================================================
// Types
// ===============================================================================

interface FileTab {
  id: string;
  path: string;
  name: string;
  content: string;
  originalContent: string;
  language: string;
  cursorLine: number;
  cursorColumn: number;
  scrollTop: number;
}

interface EditorProps {
  windowId: string;
  initialFile?: string;
}

// ===============================================================================
// Helper Functions
// ===============================================================================

function getLanguageFromPath(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  const langMap: Record<string, string> = {
    ts: 'TypeScript',
    tsx: 'TypeScript React',
    js: 'JavaScript',
    jsx: 'JavaScript React',
    rs: 'Rust',
    py: 'Python',
    json: 'JSON',
    yaml: 'YAML',
    yml: 'YAML',
    toml: 'TOML',
    md: 'Markdown',
    css: 'CSS',
    scss: 'SCSS',
    html: 'HTML',
    sh: 'Shell',
    bash: 'Bash',
    zsh: 'Shell',
  };
  return langMap[ext] ?? 'Plain Text';
}

function getFileName(path: string): string {
  return path.split('/').pop() ?? 'untitled';
}

// ===============================================================================
// Main Component
// ===============================================================================

function Editor({ windowId, initialFile }: EditorProps) {
  const [tabs, setTabs] = useState<FileTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const codeAreaRef = useRef<HTMLDivElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  // Get active tab
  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? null,
    [tabs, activeTabId]
  );

  // Check if tab has unsaved changes
  const hasUnsavedChanges = useCallback(
    (tab: FileTab) => tab.content !== tab.originalContent,
    []
  );

  // Open a file
  const openFile = useCallback(async (path: string) => {
    // Check if already open
    const existing = tabs.find((t) => t.path === path);
    if (existing) {
      setActiveTabId(existing.id);
      return;
    }

    setIsLoading(true);
    try {
      const content = await readFile(path);
      const newTab: FileTab = {
        id: crypto.randomUUID(),
        path,
        name: getFileName(path),
        content,
        originalContent: content,
        language: getLanguageFromPath(path),
        cursorLine: 0,
        cursorColumn: 0,
        scrollTop: 0,
      };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
    } catch (err) {
      console.error('Failed to open file:', err);
    }
    setIsLoading(false);
  }, [tabs]);

  // Close a tab
  const closeTab = useCallback((tabId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();

    setTabs((prev) => {
      const index = prev.findIndex((t) => t.id === tabId);
      const newTabs = prev.filter((t) => t.id !== tabId);

      // Update active tab if needed
      if (tabId === activeTabId && newTabs.length > 0) {
        const newIndex = Math.min(index, newTabs.length - 1);
        setActiveTabId(newTabs[newIndex].id);
      } else if (newTabs.length === 0) {
        setActiveTabId(null);
      }

      return newTabs;
    });
  }, [activeTabId]);

  // Save current file
  const saveFile = useCallback(async () => {
    if (!activeTab) return;

    try {
      await getIPC().invoke('save_file', {
        path: activeTab.path,
        content: activeTab.content,
      });

      // Update original content to mark as saved
      setTabs((prev) =>
        prev.map((t) =>
          t.id === activeTab.id ? { ...t, originalContent: t.content } : t
        )
      );
    } catch (err) {
      console.error('Failed to save file:', err);
    }
  }, [activeTab]);

  // Handle content change
  const handleContentChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (!activeTab) return;

    const newContent = e.target.value;
    setTabs((prev) =>
      prev.map((t) => (t.id === activeTab.id ? { ...t, content: newContent } : t))
    );
  }, [activeTab]);

  // Handle cursor position
  const handleSelect = useCallback((e: React.SyntheticEvent<HTMLTextAreaElement>) => {
    if (!activeTab) return;

    const textarea = e.target as HTMLTextAreaElement;
    const pos = textarea.selectionStart;
    const lines = textarea.value.substring(0, pos).split('\n');
    const line = lines.length - 1;
    const column = lines[lines.length - 1].length;

    setTabs((prev) =>
      prev.map((t) =>
        t.id === activeTab.id ? { ...t, cursorLine: line, cursorColumn: column } : t
      )
    );
  }, [activeTab]);

  // Handle keyboard shortcuts
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 's') {
      e.preventDefault();
      saveFile();
    }
  }, [saveFile]);

  // Sync scroll between gutter and code
  const handleScroll = useCallback(() => {
    if (codeAreaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = codeAreaRef.current.scrollTop;
    }
  }, []);

  // Open initial file if provided
  useEffect(() => {
    if (initialFile) {
      openFile(initialFile);
    }
  }, [initialFile, openFile]);

  // Parse lines for highlighting
  const lines = useMemo(() => {
    if (!activeTab) return [];
    return activeTab.content.split('\n');
  }, [activeTab]);

  // Render highlighted code
  const renderHighlightedCode = useMemo(() => {
    return lines.map((line, i) => {
      const tokens = tokenize(line);
      const isActive = activeTab?.cursorLine === i;

      return (
        <div key={i} style={lineStyle(isActive)}>
          {tokens.length === 0 ? (
            <span>&nbsp;</span>
          ) : (
            tokens.map((token, j) => (
              <span key={j} style={{ color: TOKEN_COLORS[token.type] }}>
                {token.text}
              </span>
            ))
          )}
        </div>
      );
    });
  }, [lines, activeTab?.cursorLine]);

  return (
    <div style={containerStyle} onKeyDown={handleKeyDown}>
      {/* Tab bar */}
      <div style={tabBarStyle}>
        {tabs.map((tab) => (
          <div
            key={tab.id}
            style={tabStyle(tab.id === activeTabId, hasUnsavedChanges(tab))}
            onClick={() => setActiveTabId(tab.id)}
            onMouseEnter={(e) => {
              if (tab.id !== activeTabId) {
                (e.currentTarget as HTMLElement).style.background = '#2d2d2d';
              }
            }}
            onMouseLeave={(e) => {
              if (tab.id !== activeTabId) {
                (e.currentTarget as HTMLElement).style.background = 'transparent';
              }
            }}
          >
            <FileCode size={14} color="#75beff" />
            <span>{tab.name}</span>
            {hasUnsavedChanges(tab) && (
              <Circle size={8} fill="#d4a84b" color="#d4a84b" />
            )}
            <div
              style={tabCloseStyle}
              onClick={(e) => closeTab(tab.id, e)}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLElement).style.opacity = '1';
                (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.1)';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLElement).style.opacity = '0.5';
                (e.currentTarget as HTMLElement).style.background = 'transparent';
              }}
            >
              <X size={12} />
            </div>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      {activeTab && (
        <div style={toolbarStyle}>
          <div style={pathStyle}>{activeTab.path}</div>
          <button
            style={toolbarButtonStyle}
            onClick={saveFile}
            title="Save (Cmd+S)"
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.1)';
              (e.currentTarget as HTMLElement).style.color = '#d4a84b';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'transparent';
              (e.currentTarget as HTMLElement).style.color = '#888';
            }}
          >
            <Save size={14} />
          </button>
          <button
            style={toolbarButtonStyle}
            title="Search (Cmd+F)"
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.1)';
              (e.currentTarget as HTMLElement).style.color = '#fff';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'transparent';
              (e.currentTarget as HTMLElement).style.color = '#888';
            }}
          >
            <Search size={14} />
          </button>
        </div>
      )}

      {/* Editor area */}
      <div style={editorAreaStyle}>
        {!activeTab ? (
          <div style={emptyStyle}>
            <FileCode size={40} color="#333" />
            <div style={{ fontFamily: "'Cinzel', serif", fontSize: '14px' }}>
              No file open
            </div>
            <div style={{ fontSize: '12px' }}>
              Double-click a file in Files to open it
            </div>
          </div>
        ) : isLoading ? (
          <div style={emptyStyle}>
            <div>Loading...</div>
          </div>
        ) : (
          <>
            {/* Line numbers gutter */}
            <div ref={gutterRef} style={gutterStyle}>
              {lines.map((_, i) => (
                <div key={i} style={lineNumberStyle(activeTab.cursorLine === i)}>
                  {i + 1}
                </div>
              ))}
            </div>

            {/* Code area */}
            <div ref={codeAreaRef} style={codeAreaStyle} onScroll={handleScroll}>
              <div style={codeContainerStyle}>
                {/* Highlight layer */}
                <div style={highlightLayerStyle}>{renderHighlightedCode}</div>

                {/* Textarea for input */}
                <textarea
                  ref={textareaRef}
                  value={activeTab.content}
                  onChange={handleContentChange}
                  onSelect={handleSelect}
                  onClick={handleSelect}
                  onKeyUp={handleSelect}
                  style={{
                    ...textareaStyle,
                    height: `${lines.length * 20}px`,
                  }}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                />
              </div>
            </div>
          </>
        )}
      </div>

      {/* Status bar */}
      <div style={statusBarStyle}>
        <div style={{ display: 'flex', gap: '16px' }}>
          {activeTab && (
            <>
              <span>{activeTab.language}</span>
              <span>UTF-8</span>
            </>
          )}
        </div>
        <div style={{ display: 'flex', gap: '16px' }}>
          {activeTab && (
            <>
              <span>
                Ln {activeTab.cursorLine + 1}, Col {activeTab.cursorColumn + 1}
              </span>
              <span>{lines.length} lines</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default Editor;
