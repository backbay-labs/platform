/**
 * File Explorer App - Browse workcell directory tree.
 *
 * Features:
 * - Tree view of workcell directory
 * - File icons based on extension
 * - Folder navigation
 * - Double-click to open files
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Folder,
  FolderOpen,
  File,
  FileCode,
  FileJson,
  FileText,
  FileType,
  Image,
  ChevronRight,
  ChevronDown,
  RefreshCw,
  Home,
} from 'lucide-react';
import { listDirectory, onFileChange, type FileEntry, type FileChange } from '../ipc';

// ═══════════════════════════════════════════════════════════════════════════
// Types
// ═══════════════════════════════════════════════════════════════════════════

interface TreeNode extends FileEntry {
  children?: TreeNode[];
  isExpanded?: boolean;
  isLoading?: boolean;
}

// ═══════════════════════════════════════════════════════════════════════════
// File Icons
// ═══════════════════════════════════════════════════════════════════════════

const iconProps = { size: 16, strokeWidth: 1.5 };

function getFileIcon(name: string, isDirectory: boolean, isExpanded?: boolean) {
  if (isDirectory) {
    return isExpanded ? (
      <FolderOpen {...iconProps} color="#d4a84b" />
    ) : (
      <Folder {...iconProps} color="#d4a84b" />
    );
  }

  const ext = name.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'ts':
    case 'tsx':
    case 'js':
    case 'jsx':
    case 'rs':
    case 'py':
    case 'go':
    case 'rb':
    case 'java':
    case 'c':
    case 'cpp':
    case 'h':
      return <FileCode {...iconProps} color="#5dade2" />;
    case 'json':
    case 'yaml':
    case 'yml':
    case 'toml':
      return <FileJson {...iconProps} color="#f39c12" />;
    case 'md':
    case 'txt':
    case 'readme':
      return <FileText {...iconProps} color="#888" />;
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'gif':
    case 'svg':
    case 'webp':
      return <Image {...iconProps} color="#9b59b6" />;
    case 'css':
    case 'scss':
    case 'sass':
    case 'less':
      return <FileType {...iconProps} color="#1abc9c" />;
    default:
      return <File {...iconProps} color="#666" />;
  }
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
  fontSize: '13px',
};

const toolbarStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  padding: '8px 12px',
  borderBottom: '1px solid #333',
  background: '#111',
};

const toolbarButtonStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '28px',
  height: '28px',
  background: 'transparent',
  border: '1px solid #333',
  borderRadius: '4px',
  color: '#888',
  cursor: 'pointer',
  transition: 'all 0.15s ease',
};

const pathBarStyle: React.CSSProperties = {
  flex: 1,
  display: 'flex',
  alignItems: 'center',
  gap: '4px',
  padding: '4px 8px',
  background: '#1a1a1a',
  borderRadius: '4px',
  fontSize: '12px',
  color: '#888',
  overflow: 'hidden',
};

const treeStyle: React.CSSProperties = {
  flex: 1,
  overflow: 'auto',
  padding: '8px 0',
};

const treeNodeStyle = (depth: number, selected: boolean): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  gap: '4px',
  padding: '4px 8px',
  paddingLeft: `${8 + depth * 16}px`,
  cursor: 'pointer',
  transition: 'background 0.1s ease',
  background: selected ? 'rgba(212, 168, 75, 0.15)' : 'transparent',
  borderLeft: selected ? '2px solid #d4a84b' : '2px solid transparent',
});

const chevronStyle: React.CSSProperties = {
  width: '16px',
  height: '16px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#666',
};

const nameStyle: React.CSSProperties = {
  flex: 1,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  fontFamily: "'Rajdhani', sans-serif",
};

const sizeStyle: React.CSSProperties = {
  fontSize: '11px',
  color: '#666',
  fontFamily: "'JetBrains Mono', monospace",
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

// ═══════════════════════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════════════════════

function formatSize(bytes?: number): string {
  if (bytes === undefined) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ═══════════════════════════════════════════════════════════════════════════
// Tree Node Component
// ═══════════════════════════════════════════════════════════════════════════

interface TreeNodeProps {
  node: TreeNode;
  depth: number;
  selected: string | null;
  onSelect: (path: string) => void;
  onToggle: (path: string) => void;
  onOpen: (path: string, isDirectory: boolean) => void;
}

function TreeNodeComponent({
  node,
  depth,
  selected,
  onSelect,
  onToggle,
  onOpen,
}: TreeNodeProps) {
  const isSelected = selected === node.path;

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onSelect(node.path);
      if (node.isDirectory) {
        onToggle(node.path);
      }
    },
    [node, onSelect, onToggle]
  );

  const handleDoubleClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onOpen(node.path, node.isDirectory);
    },
    [node, onOpen]
  );

  return (
    <>
      <div
        style={treeNodeStyle(depth, isSelected)}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onMouseEnter={(e) => {
          if (!isSelected) {
            (e.target as HTMLElement).style.background = 'rgba(255, 255, 255, 0.03)';
          }
        }}
        onMouseLeave={(e) => {
          if (!isSelected) {
            (e.target as HTMLElement).style.background = 'transparent';
          }
        }}
      >
        {/* Expand/collapse chevron */}
        <span style={chevronStyle}>
          {node.isDirectory ? (
            node.isExpanded ? (
              <ChevronDown size={14} />
            ) : (
              <ChevronRight size={14} />
            )
          ) : null}
        </span>

        {/* Icon */}
        {getFileIcon(node.name, node.isDirectory, node.isExpanded)}

        {/* Name */}
        <span style={nameStyle}>{node.name}</span>

        {/* Size (for files) */}
        {!node.isDirectory && <span style={sizeStyle}>{formatSize(node.size)}</span>}
      </div>

      {/* Children (if expanded) */}
      {node.isDirectory && node.isExpanded && node.children && (
        <>
          {node.children.map((child) => (
            <TreeNodeComponent
              key={child.path}
              node={child}
              depth={depth + 1}
              selected={selected}
              onSelect={onSelect}
              onToggle={onToggle}
              onOpen={onOpen}
            />
          ))}
        </>
      )}
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Main Component
// ═══════════════════════════════════════════════════════════════════════════

interface FileExplorerProps {
  windowId: string;
  onOpenFile?: (path: string) => void;
}

export function FileExplorer({ windowId, onOpenFile }: FileExplorerProps) {
  const [rootPath, setRootPath] = useState('/');
  const [tree, setTree] = useState<TreeNode[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Load root directory
  const loadDirectory = useCallback(async (path: string) => {
    setIsLoading(true);
    try {
      const entries = await listDirectory(path);
      // Sort: directories first, then alphabetically
      entries.sort((a, b) => {
        if (a.isDirectory && !b.isDirectory) return -1;
        if (!a.isDirectory && b.isDirectory) return 1;
        return a.name.localeCompare(b.name);
      });
      setTree(entries.map((entry) => ({ ...entry, children: undefined, isExpanded: false })));
    } catch (err) {
      console.error('Failed to load directory:', err);
      setTree([]);
    }
    setIsLoading(false);
  }, []);

  // Initial load
  useEffect(() => {
    loadDirectory(rootPath);
  }, [rootPath, loadDirectory]);

  // Subscribe to file changes
  useEffect(() => {
    const unsubscribe = onFileChange((_change: FileChange) => {
      // Refresh on file changes
      loadDirectory(rootPath);
    });
    return unsubscribe;
  }, [rootPath, loadDirectory]);

  // Handle toggle (expand/collapse)
  const handleToggle = useCallback(
    async (path: string) => {
      setTree((prev) => {
        const updateNode = (nodes: TreeNode[]): TreeNode[] => {
          return nodes.map((node) => {
            if (node.path === path) {
              if (node.isExpanded) {
                // Collapse
                return { ...node, isExpanded: false };
              } else {
                // Expand - load children
                return { ...node, isExpanded: true, isLoading: true };
              }
            }
            if (node.children) {
              return { ...node, children: updateNode(node.children) };
            }
            return node;
          });
        };
        return updateNode(prev);
      });

      // Load children for expanded node
      const entries = await listDirectory(path);
      entries.sort((a, b) => {
        if (a.isDirectory && !b.isDirectory) return -1;
        if (!a.isDirectory && b.isDirectory) return 1;
        return a.name.localeCompare(b.name);
      });

      setTree((prev) => {
        const updateNode = (nodes: TreeNode[]): TreeNode[] => {
          return nodes.map((node) => {
            if (node.path === path) {
              return {
                ...node,
                children: entries.map((e) => ({ ...e, children: undefined, isExpanded: false })),
                isLoading: false,
              };
            }
            if (node.children) {
              return { ...node, children: updateNode(node.children) };
            }
            return node;
          });
        };
        return updateNode(prev);
      });
    },
    []
  );

  // Handle open (double-click)
  const handleOpen = useCallback(
    (path: string, isDirectory: boolean) => {
      if (isDirectory) {
        // Navigate into directory
        setRootPath(path);
      } else {
        // Open file
        onOpenFile?.(path);
      }
    },
    [onOpenFile]
  );

  // Handle refresh
  const handleRefresh = useCallback(() => {
    loadDirectory(rootPath);
  }, [rootPath, loadDirectory]);

  // Handle go home
  const handleHome = useCallback(() => {
    setRootPath('/');
  }, []);

  // Current path segments for breadcrumb
  const pathSegments = useMemo(() => {
    return rootPath.split('/').filter(Boolean);
  }, [rootPath]);

  return (
    <div style={containerStyle}>
      {/* Toolbar */}
      <div style={toolbarStyle}>
        <button
          style={toolbarButtonStyle}
          onClick={handleHome}
          title="Go to root"
          onMouseEnter={(e) => {
            (e.target as HTMLElement).style.borderColor = '#d4a84b';
            (e.target as HTMLElement).style.color = '#d4a84b';
          }}
          onMouseLeave={(e) => {
            (e.target as HTMLElement).style.borderColor = '#333';
            (e.target as HTMLElement).style.color = '#888';
          }}
        >
          <Home size={14} />
        </button>
        <button
          style={toolbarButtonStyle}
          onClick={handleRefresh}
          title="Refresh"
          onMouseEnter={(e) => {
            (e.target as HTMLElement).style.borderColor = '#d4a84b';
            (e.target as HTMLElement).style.color = '#d4a84b';
          }}
          onMouseLeave={(e) => {
            (e.target as HTMLElement).style.borderColor = '#333';
            (e.target as HTMLElement).style.color = '#888';
          }}
        >
          <RefreshCw size={14} />
        </button>

        {/* Path bar */}
        <div style={pathBarStyle}>
          <span
            style={{ cursor: 'pointer', color: '#d4a84b' }}
            onClick={() => setRootPath('/')}
          >
            /
          </span>
          {pathSegments.map((segment, i) => (
            <React.Fragment key={i}>
              <ChevronRight size={12} color="#444" />
              <span
                style={{ cursor: 'pointer' }}
                onClick={() => setRootPath('/' + pathSegments.slice(0, i + 1).join('/'))}
              >
                {segment}
              </span>
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Tree view */}
      <div style={treeStyle}>
        {isLoading ? (
          <div style={emptyStyle}>
            <RefreshCw size={24} color="#d4a84b" className="animate-spin" />
            <span>Loading...</span>
          </div>
        ) : tree.length === 0 ? (
          <div style={emptyStyle}>
            <Folder size={32} color="#666" />
            <span>Empty directory</span>
          </div>
        ) : (
          tree.map((node) => (
            <TreeNodeComponent
              key={node.path}
              node={node}
              depth={0}
              selected={selected}
              onSelect={setSelected}
              onToggle={handleToggle}
              onOpen={handleOpen}
            />
          ))
        )}
      </div>
    </div>
  );
}
