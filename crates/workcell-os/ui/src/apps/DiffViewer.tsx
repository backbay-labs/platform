/**
 * Diff Viewer App - Shows git diffs or file comparisons.
 *
 * Features:
 * - Side-by-side or unified diff view
 * - Line highlighting (green=added, red=removed)
 * - File path header
 * - Chunk navigation (prev/next change)
 * - Line numbers for both sides
 * - Expandable context lines
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  GitBranch,
  ChevronDown,
  ChevronUp,
  Columns,
  Rows,
  RefreshCw,
  FileText,
  Plus,
  Minus,
  ChevronRight,
} from 'lucide-react';
import { getIPC } from '../ipc';

// ===============================================================================
// Types
// ===============================================================================

interface DiffLine {
  type: 'add' | 'remove' | 'context' | 'header' | 'chunk';
  content: string;
  oldLineNum?: number;
  newLineNum?: number;
}

interface DiffHunk {
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
  header: string;
  lines: DiffLine[];
}

interface DiffFile {
  oldPath: string;
  newPath: string;
  hunks: DiffHunk[];
  additions: number;
  deletions: number;
}

interface DiffViewerProps {
  windowId: string;
  leftFile?: string;
  rightFile?: string;
  diffText?: string;
}

type ViewMode = 'unified' | 'split';

// ===============================================================================
// Diff Parser
// ===============================================================================

function parseDiff(diffText: string): DiffFile[] {
  const files: DiffFile[] = [];
  const lines = diffText.split('\n');

  let currentFile: DiffFile | null = null;
  let currentHunk: DiffHunk | null = null;
  let oldLineNum = 0;
  let newLineNum = 0;

  for (const line of lines) {
    // New file header (diff --git a/... b/...)
    if (line.startsWith('diff --git')) {
      if (currentFile) {
        files.push(currentFile);
      }
      const match = line.match(/diff --git a\/(.*) b\/(.*)/);
      currentFile = {
        oldPath: match?.[1] ?? '',
        newPath: match?.[2] ?? '',
        hunks: [],
        additions: 0,
        deletions: 0,
      };
      currentHunk = null;
      continue;
    }

    // File rename or mode change (skip for now)
    if (line.startsWith('---') || line.startsWith('+++')) {
      continue;
    }

    // Hunk header (@@ -1,10 +1,12 @@)
    const hunkMatch = line.match(/^@@ -(\d+),?(\d*) \+(\d+),?(\d*) @@(.*)?/);
    if (hunkMatch) {
      currentHunk = {
        oldStart: parseInt(hunkMatch[1], 10),
        oldCount: parseInt(hunkMatch[2] || '1', 10),
        newStart: parseInt(hunkMatch[3], 10),
        newCount: parseInt(hunkMatch[4] || '1', 10),
        header: line,
        lines: [],
      };
      oldLineNum = currentHunk.oldStart;
      newLineNum = currentHunk.newStart;

      currentHunk.lines.push({
        type: 'chunk',
        content: line,
      });

      if (currentFile) {
        currentFile.hunks.push(currentHunk);
      }
      continue;
    }

    // Content lines
    if (currentHunk) {
      if (line.startsWith('+')) {
        currentHunk.lines.push({
          type: 'add',
          content: line.slice(1),
          newLineNum: newLineNum++,
        });
        if (currentFile) currentFile.additions++;
      } else if (line.startsWith('-')) {
        currentHunk.lines.push({
          type: 'remove',
          content: line.slice(1),
          oldLineNum: oldLineNum++,
        });
        if (currentFile) currentFile.deletions++;
      } else if (line.startsWith(' ')) {
        currentHunk.lines.push({
          type: 'context',
          content: line.slice(1),
          oldLineNum: oldLineNum++,
          newLineNum: newLineNum++,
        });
      }
    }
  }

  if (currentFile) {
    files.push(currentFile);
  }

  return files;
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

const toolbarStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  padding: '8px 12px',
  background: '#252526',
  borderBottom: '1px solid #3c3c3c',
};

const toolbarButtonStyle = (isActive: boolean = false): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '28px',
  height: '28px',
  background: isActive ? 'rgba(212, 168, 75, 0.15)' : 'transparent',
  border: isActive ? '1px solid #d4a84b' : '1px solid #3c3c3c',
  borderRadius: '4px',
  color: isActive ? '#d4a84b' : '#888',
  cursor: 'pointer',
  transition: 'all 0.15s ease',
});

const fileListStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  background: '#252526',
  borderBottom: '1px solid #3c3c3c',
  maxHeight: '150px',
  overflow: 'auto',
};

const fileItemStyle = (isActive: boolean): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  padding: '6px 12px',
  background: isActive ? 'rgba(212, 168, 75, 0.1)' : 'transparent',
  borderLeft: isActive ? '2px solid #d4a84b' : '2px solid transparent',
  cursor: 'pointer',
  fontSize: '12px',
  transition: 'all 0.1s ease',
});

const statsStyle: React.CSSProperties = {
  display: 'flex',
  gap: '8px',
  marginLeft: 'auto',
  fontSize: '11px',
};

const additionStyle: React.CSSProperties = {
  color: '#22c55e',
};

const deletionStyle: React.CSSProperties = {
  color: '#ef4444',
};

const diffAreaStyle: React.CSSProperties = {
  flex: 1,
  overflow: 'auto',
};

// Unified view styles
const unifiedLineStyle = (type: DiffLine['type']): React.CSSProperties => ({
  display: 'flex',
  minHeight: '20px',
  lineHeight: '20px',
  background:
    type === 'add'
      ? 'rgba(34, 197, 94, 0.15)'
      : type === 'remove'
        ? 'rgba(239, 68, 68, 0.15)'
        : type === 'chunk'
          ? 'rgba(100, 100, 100, 0.2)'
          : 'transparent',
  borderLeft:
    type === 'add'
      ? '3px solid #22c55e'
      : type === 'remove'
        ? '3px solid #ef4444'
        : '3px solid transparent',
});

const lineNumberStyle: React.CSSProperties = {
  width: '50px',
  minWidth: '50px',
  textAlign: 'right',
  paddingRight: '8px',
  color: '#5a5a5a',
  userSelect: 'none',
  borderRight: '1px solid #3c3c3c',
  fontSize: '12px',
};

const lineContentStyle = (type: DiffLine['type']): React.CSSProperties => ({
  flex: 1,
  padding: '0 12px',
  whiteSpace: 'pre',
  color:
    type === 'add'
      ? '#4ade80'
      : type === 'remove'
        ? '#f87171'
        : type === 'chunk'
          ? '#888'
          : '#d4d4d4',
});

const lineSignStyle: React.CSSProperties = {
  width: '20px',
  textAlign: 'center',
  color: '#888',
  userSelect: 'none',
};

// Split view styles
const splitContainerStyle: React.CSSProperties = {
  display: 'flex',
  flex: 1,
  overflow: 'hidden',
};

const splitPaneStyle: React.CSSProperties = {
  flex: 1,
  overflow: 'auto',
  borderRight: '1px solid #3c3c3c',
};

const splitHeaderStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  padding: '4px 12px',
  background: '#2d2d2d',
  borderBottom: '1px solid #3c3c3c',
  fontSize: '11px',
  color: '#888',
  position: 'sticky',
  top: 0,
  zIndex: 1,
};

const splitLineStyle = (type: 'add' | 'remove' | 'context' | 'empty'): React.CSSProperties => ({
  display: 'flex',
  minHeight: '20px',
  lineHeight: '20px',
  background:
    type === 'add'
      ? 'rgba(34, 197, 94, 0.15)'
      : type === 'remove'
        ? 'rgba(239, 68, 68, 0.15)'
        : 'transparent',
});

const emptyLineStyle: React.CSSProperties = {
  display: 'flex',
  minHeight: '20px',
  lineHeight: '20px',
  background: 'rgba(100, 100, 100, 0.1)',
};

const hunkHeaderStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  padding: '4px 12px',
  background: 'rgba(100, 100, 100, 0.2)',
  color: '#888',
  fontSize: '11px',
  borderTop: '1px solid #3c3c3c',
  borderBottom: '1px solid #3c3c3c',
  cursor: 'pointer',
};

const emptyStateStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  height: '100%',
  color: '#666',
  gap: '12px',
};

const statusBarStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '4px 12px',
  background: '#1e1e1e',
  borderTop: '1px solid #3c3c3c',
  fontSize: '11px',
  color: '#888',
};

const navButtonStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '4px',
  padding: '2px 8px',
  background: 'transparent',
  border: '1px solid #3c3c3c',
  borderRadius: '3px',
  color: '#888',
  cursor: 'pointer',
  fontSize: '11px',
  transition: 'all 0.1s ease',
};

// ===============================================================================
// Main Component
// ===============================================================================

function DiffViewer({ windowId, leftFile, rightFile, diffText }: DiffViewerProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('unified');
  const [files, setFiles] = useState<DiffFile[]>([]);
  const [activeFileIndex, setActiveFileIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [collapsedHunks, setCollapsedHunks] = useState<Set<string>>(new Set());
  const [currentHunkIndex, setCurrentHunkIndex] = useState(0);

  const diffAreaRef = useRef<HTMLDivElement>(null);
  const hunkRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  // Load diff data
  const loadDiff = useCallback(async () => {
    setIsLoading(true);

    try {
      let text = diffText;

      if (!text) {
        // If no diff text provided, get git diff from IPC
        text = await getIPC().invoke<string>('get_git_diff');
      }

      if (text) {
        const parsed = parseDiff(text);
        setFiles(parsed);
        setActiveFileIndex(0);
      }
    } catch (err) {
      console.error('Failed to load diff:', err);
    }

    setIsLoading(false);
  }, [diffText]);

  // Initial load
  useEffect(() => {
    loadDiff();
  }, [loadDiff]);

  // Get active file
  const activeFile = useMemo(() => files[activeFileIndex] ?? null, [files, activeFileIndex]);

  // Toggle hunk collapse
  const toggleHunk = useCallback((hunkId: string) => {
    setCollapsedHunks((prev) => {
      const next = new Set(prev);
      if (next.has(hunkId)) {
        next.delete(hunkId);
      } else {
        next.add(hunkId);
      }
      return next;
    });
  }, []);

  // Navigate to next/prev hunk
  const navigateHunk = useCallback((direction: 'prev' | 'next') => {
    if (!activeFile) return;

    const totalHunks = activeFile.hunks.length;
    if (totalHunks === 0) return;

    const newIndex =
      direction === 'next'
        ? Math.min(currentHunkIndex + 1, totalHunks - 1)
        : Math.max(currentHunkIndex - 1, 0);

    setCurrentHunkIndex(newIndex);

    // Scroll to hunk
    const hunkId = `${activeFileIndex}-${newIndex}`;
    const element = hunkRefs.current.get(hunkId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [activeFile, activeFileIndex, currentHunkIndex]);

  // Calculate total stats
  const totalStats = useMemo(() => {
    return files.reduce(
      (acc, file) => ({
        additions: acc.additions + file.additions,
        deletions: acc.deletions + file.deletions,
      }),
      { additions: 0, deletions: 0 }
    );
  }, [files]);

  // Render unified diff view
  const renderUnifiedDiff = useCallback(() => {
    if (!activeFile) return null;

    return (
      <div ref={diffAreaRef} style={diffAreaStyle}>
        {activeFile.hunks.map((hunk, hunkIndex) => {
          const hunkId = `${activeFileIndex}-${hunkIndex}`;
          const isCollapsed = collapsedHunks.has(hunkId);

          return (
            <div key={hunkId} ref={(el) => { if (el) hunkRefs.current.set(hunkId, el); }}>
              {/* Hunk header */}
              <div
                style={hunkHeaderStyle}
                onClick={() => toggleHunk(hunkId)}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.background = 'rgba(100, 100, 100, 0.3)';
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.background = 'rgba(100, 100, 100, 0.2)';
                }}
              >
                {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                <span>{hunk.header}</span>
              </div>

              {/* Hunk content */}
              {!isCollapsed &&
                hunk.lines
                  .filter((l) => l.type !== 'chunk')
                  .map((line, lineIndex) => (
                    <div key={lineIndex} style={unifiedLineStyle(line.type)}>
                      <div style={lineNumberStyle}>{line.oldLineNum ?? ''}</div>
                      <div style={lineNumberStyle}>{line.newLineNum ?? ''}</div>
                      <div style={lineSignStyle}>
                        {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '}
                      </div>
                      <div style={lineContentStyle(line.type)}>{line.content || ' '}</div>
                    </div>
                  ))}
            </div>
          );
        })}
      </div>
    );
  }, [activeFile, activeFileIndex, collapsedHunks, toggleHunk]);

  // Render split diff view
  const renderSplitDiff = useCallback(() => {
    if (!activeFile) return null;

    // Build parallel line arrays for left (old) and right (new) sides
    const buildSplitLines = () => {
      const leftLines: Array<{ lineNum?: number; content: string; type: 'remove' | 'context' | 'empty' }> = [];
      const rightLines: Array<{ lineNum?: number; content: string; type: 'add' | 'context' | 'empty' }> = [];

      for (const hunk of activeFile.hunks) {
        let i = 0;
        const lines = hunk.lines.filter((l) => l.type !== 'chunk');

        while (i < lines.length) {
          const line = lines[i];

          if (line.type === 'context') {
            leftLines.push({ lineNum: line.oldLineNum, content: line.content, type: 'context' });
            rightLines.push({ lineNum: line.newLineNum, content: line.content, type: 'context' });
            i++;
          } else if (line.type === 'remove') {
            // Check if next line is an add (change)
            const nextLine = lines[i + 1];
            if (nextLine?.type === 'add') {
              leftLines.push({ lineNum: line.oldLineNum, content: line.content, type: 'remove' });
              rightLines.push({ lineNum: nextLine.newLineNum, content: nextLine.content, type: 'add' });
              i += 2;
            } else {
              leftLines.push({ lineNum: line.oldLineNum, content: line.content, type: 'remove' });
              rightLines.push({ content: '', type: 'empty' });
              i++;
            }
          } else if (line.type === 'add') {
            leftLines.push({ content: '', type: 'empty' });
            rightLines.push({ lineNum: line.newLineNum, content: line.content, type: 'add' });
            i++;
          } else {
            i++;
          }
        }
      }

      return { leftLines, rightLines };
    };

    const { leftLines, rightLines } = buildSplitLines();

    return (
      <div style={splitContainerStyle}>
        {/* Left pane (old) */}
        <div style={splitPaneStyle}>
          <div style={splitHeaderStyle}>
            <Minus size={12} color="#ef4444" />
            <span>{activeFile.oldPath || 'Original'}</span>
          </div>
          {leftLines.map((line, i) => (
            <div
              key={i}
              style={line.type === 'empty' ? emptyLineStyle : splitLineStyle(line.type)}
            >
              <div style={lineNumberStyle}>{line.lineNum ?? ''}</div>
              <div style={lineContentStyle(line.type === 'empty' ? 'context' : line.type)}>
                {line.content || ' '}
              </div>
            </div>
          ))}
        </div>

        {/* Right pane (new) */}
        <div style={{ ...splitPaneStyle, borderRight: 'none' }}>
          <div style={splitHeaderStyle}>
            <Plus size={12} color="#22c55e" />
            <span>{activeFile.newPath || 'Modified'}</span>
          </div>
          {rightLines.map((line, i) => (
            <div
              key={i}
              style={line.type === 'empty' ? emptyLineStyle : splitLineStyle(line.type)}
            >
              <div style={lineNumberStyle}>{line.lineNum ?? ''}</div>
              <div style={lineContentStyle(line.type === 'empty' ? 'context' : line.type)}>
                {line.content || ' '}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }, [activeFile]);

  return (
    <div style={containerStyle}>
      {/* Toolbar */}
      <div style={toolbarStyle}>
        <button
          style={toolbarButtonStyle(viewMode === 'unified')}
          onClick={() => setViewMode('unified')}
          title="Unified view"
          onMouseEnter={(e) => {
            if (viewMode !== 'unified') {
              (e.currentTarget as HTMLElement).style.borderColor = '#666';
            }
          }}
          onMouseLeave={(e) => {
            if (viewMode !== 'unified') {
              (e.currentTarget as HTMLElement).style.borderColor = '#3c3c3c';
            }
          }}
        >
          <Rows size={14} />
        </button>
        <button
          style={toolbarButtonStyle(viewMode === 'split')}
          onClick={() => setViewMode('split')}
          title="Split view"
          onMouseEnter={(e) => {
            if (viewMode !== 'split') {
              (e.currentTarget as HTMLElement).style.borderColor = '#666';
            }
          }}
          onMouseLeave={(e) => {
            if (viewMode !== 'split') {
              (e.currentTarget as HTMLElement).style.borderColor = '#3c3c3c';
            }
          }}
        >
          <Columns size={14} />
        </button>

        <div style={{ width: '1px', height: '20px', background: '#3c3c3c', margin: '0 4px' }} />

        <button
          style={toolbarButtonStyle()}
          onClick={loadDiff}
          title="Refresh"
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = '#d4a84b';
            (e.currentTarget as HTMLElement).style.color = '#d4a84b';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = '#3c3c3c';
            (e.currentTarget as HTMLElement).style.color = '#888';
          }}
        >
          <RefreshCw size={14} />
        </button>

        <div style={{ flex: 1 }} />

        {/* Stats */}
        <div style={statsStyle}>
          <span style={additionStyle}>+{totalStats.additions}</span>
          <span style={deletionStyle}>-{totalStats.deletions}</span>
        </div>
      </div>

      {/* File list */}
      {files.length > 1 && (
        <div style={fileListStyle}>
          {files.map((file, index) => (
            <div
              key={index}
              style={fileItemStyle(index === activeFileIndex)}
              onClick={() => setActiveFileIndex(index)}
              onMouseEnter={(e) => {
                if (index !== activeFileIndex) {
                  (e.currentTarget as HTMLElement).style.background = 'rgba(255, 255, 255, 0.03)';
                }
              }}
              onMouseLeave={(e) => {
                if (index !== activeFileIndex) {
                  (e.currentTarget as HTMLElement).style.background = 'transparent';
                }
              }}
            >
              <FileText size={14} color="#75beff" />
              <span>{file.newPath || file.oldPath}</span>
              <div style={statsStyle}>
                <span style={additionStyle}>+{file.additions}</span>
                <span style={deletionStyle}>-{file.deletions}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Diff content */}
      {isLoading ? (
        <div style={emptyStateStyle}>
          <RefreshCw size={24} color="#d4a84b" style={{ animation: 'spin 1s linear infinite' }} />
          <span>Loading diff...</span>
          <style>{`
            @keyframes spin {
              from { transform: rotate(0deg); }
              to { transform: rotate(360deg); }
            }
          `}</style>
        </div>
      ) : files.length === 0 ? (
        <div style={emptyStateStyle}>
          <GitBranch size={40} color="#333" />
          <div style={{ fontFamily: "'Cinzel', serif", fontSize: '14px' }}>No changes</div>
          <div style={{ fontSize: '12px' }}>Working tree is clean</div>
        </div>
      ) : viewMode === 'unified' ? (
        renderUnifiedDiff()
      ) : (
        renderSplitDiff()
      )}

      {/* Status bar */}
      <div style={statusBarStyle}>
        <div style={{ display: 'flex', gap: '8px' }}>
          {activeFile && (
            <>
              <span>{activeFile.newPath || activeFile.oldPath}</span>
              <span style={{ color: '#555' }}>|</span>
              <span>{activeFile.hunks.length} hunks</span>
            </>
          )}
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {activeFile && activeFile.hunks.length > 0 && (
            <>
              <button
                style={navButtonStyle}
                onClick={() => navigateHunk('prev')}
                disabled={currentHunkIndex === 0}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.borderColor = '#666';
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.borderColor = '#3c3c3c';
                }}
              >
                <ChevronUp size={12} />
                Prev
              </button>
              <span>
                {currentHunkIndex + 1} / {activeFile.hunks.length}
              </span>
              <button
                style={navButtonStyle}
                onClick={() => navigateHunk('next')}
                disabled={currentHunkIndex === activeFile.hunks.length - 1}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.borderColor = '#666';
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.borderColor = '#3c3c3c';
                }}
              >
                Next
                <ChevronDown size={12} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default DiffViewer;
