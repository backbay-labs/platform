/**
 * File Explorer App - Browse workcell directory tree.
 *
 * Features:
 * - Tree view of workcell directory
 * - File icons based on extension
 * - Folder navigation
 * - Double-click to open files
 * - Context menu (right-click: Open, Copy Path, Delete)
 * - Drag-and-drop reordering
 * - File size and modified date columns
 * - Sorting (by name, size, date)
 * - New file/folder buttons
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
  Plus,
  FolderPlus,
  ArrowUpDown,
  Copy,
  Trash2,
  ExternalLink,
  MoreVertical,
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

type SortKey = 'name' | 'size' | 'modifiedAt';
type SortDirection = 'asc' | 'desc';

interface ContextMenuState {
  show: boolean;
  x: number;
  y: number;
  node: TreeNode | null;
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

const headerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  padding: '8px 12px',
  borderBottom: '1px solid #222',
  background: '#0a0a0a',
  fontSize: '11px',
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  color: '#666',
  userSelect: 'none',
};

const headerColumnStyle = (flex: number, sortable: boolean): React.CSSProperties => ({
  flex,
  display: 'flex',
  alignItems: 'center',
  gap: '4px',
  cursor: sortable ? 'pointer' : 'default',
  transition: 'color 0.15s ease',
});

const treeStyle: React.CSSProperties = {
  flex: 1,
  overflow: 'auto',
};

const treeNodeStyle = (depth: number, selected: boolean, isDragOver: boolean): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  gap: '4px',
  padding: '6px 12px',
  paddingLeft: `${12 + depth * 16}px`,
  cursor: 'pointer',
  transition: 'background 0.1s ease',
  background: isDragOver
    ? 'rgba(212, 168, 75, 0.2)'
    : selected
      ? 'rgba(212, 168, 75, 0.15)'
      : 'transparent',
  borderLeft: selected ? '2px solid #d4a84b' : '2px solid transparent',
});

const chevronStyle: React.CSSProperties = {
  width: '16px',
  height: '16px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#666',
  flexShrink: 0,
};

const nameColumnStyle: React.CSSProperties = {
  flex: 3,
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  overflow: 'hidden',
};

const nameStyle: React.CSSProperties = {
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  fontFamily: "'Rajdhani', sans-serif",
};

const sizeColumnStyle: React.CSSProperties = {
  flex: 1,
  fontSize: '11px',
  color: '#666',
  fontFamily: "'JetBrains Mono', monospace",
  textAlign: 'right',
};

const dateColumnStyle: React.CSSProperties = {
  flex: 2,
  fontSize: '11px',
  color: '#555',
  textAlign: 'right',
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

const contextMenuStyle: React.CSSProperties = {
  position: 'fixed',
  background: '#1a1a1a',
  border: '1px solid #333',
  borderRadius: '6px',
  boxShadow: '0 4px 16px rgba(0, 0, 0, 0.5)',
  padding: '4px 0',
  minWidth: '180px',
  zIndex: 9999,
};

const contextMenuItemStyle = (isDestructive?: boolean): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  gap: '10px',
  padding: '8px 14px',
  cursor: 'pointer',
  color: isDestructive ? '#e74c3c' : '#e0e0e0',
  fontSize: '13px',
  transition: 'background 0.1s ease',
});

const contextMenuDividerStyle: React.CSSProperties = {
  height: '1px',
  background: '#333',
  margin: '4px 0',
};

const statusBarStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '6px 12px',
  borderTop: '1px solid #222',
  background: '#0a0a0a',
  fontSize: '11px',
  color: '#666',
};

// ═══════════════════════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════════════════════

function formatSize(bytes?: number): string {
  if (bytes === undefined) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(timestamp?: number): string {
  if (!timestamp) return '-';
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now.getTime() - date.getTime();

  // Today
  if (diff < 24 * 60 * 60 * 1000 && date.getDate() === now.getDate()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  // This year
  if (date.getFullYear() === now.getFullYear()) {
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }
  // Other
  return date.toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
}

function sortNodes(nodes: TreeNode[], sortKey: SortKey, sortDir: SortDirection): TreeNode[] {
  const sorted = [...nodes].sort((a, b) => {
    // Directories always first
    if (a.isDirectory && !b.isDirectory) return -1;
    if (!a.isDirectory && b.isDirectory) return 1;

    let cmp = 0;
    switch (sortKey) {
      case 'name':
        cmp = a.name.localeCompare(b.name);
        break;
      case 'size':
        cmp = (a.size ?? 0) - (b.size ?? 0);
        break;
      case 'modifiedAt':
        cmp = (a.modifiedAt ?? 0) - (b.modifiedAt ?? 0);
        break;
    }
    return sortDir === 'asc' ? cmp : -cmp;
  });
  return sorted;
}

// ═══════════════════════════════════════════════════════════════════════════
// Tree Node Component
// ═══════════════════════════════════════════════════════════════════════════

interface TreeNodeProps {
  node: TreeNode;
  depth: number;
  selected: string | null;
  dragOverPath: string | null;
  onSelect: (path: string) => void;
  onToggle: (path: string) => void;
  onOpen: (path: string, isDirectory: boolean) => void;
  onContextMenu: (e: React.MouseEvent, node: TreeNode) => void;
  onDragStart: (e: React.DragEvent, node: TreeNode) => void;
  onDragOver: (e: React.DragEvent, node: TreeNode) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent, node: TreeNode) => void;
  sortKey: SortKey;
  sortDir: SortDirection;
}

function TreeNodeComponent({
  node,
  depth,
  selected,
  dragOverPath,
  onSelect,
  onToggle,
  onOpen,
  onContextMenu,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  sortKey,
  sortDir,
}: TreeNodeProps) {
  const isSelected = selected === node.path;
  const isDragOver = dragOverPath === node.path && node.isDirectory;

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

  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onSelect(node.path);
      onContextMenu(e, node);
    },
    [node, onSelect, onContextMenu]
  );

  // Sort children if present
  const sortedChildren = useMemo(() => {
    if (!node.children) return [];
    return sortNodes(node.children, sortKey, sortDir);
  }, [node.children, sortKey, sortDir]);

  return (
    <>
      <div
        style={treeNodeStyle(depth, isSelected, isDragOver)}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onContextMenu={handleContextMenu}
        draggable
        onDragStart={(e) => onDragStart(e, node)}
        onDragOver={(e) => onDragOver(e, node)}
        onDragLeave={onDragLeave}
        onDrop={(e) => onDrop(e, node)}
        onMouseEnter={(e) => {
          if (!isSelected && !isDragOver) {
            (e.currentTarget as HTMLElement).style.background = 'rgba(255, 255, 255, 0.03)';
          }
        }}
        onMouseLeave={(e) => {
          if (!isSelected && !isDragOver) {
            (e.currentTarget as HTMLElement).style.background = 'transparent';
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

        {/* Name column */}
        <div style={nameColumnStyle}>
          {getFileIcon(node.name, node.isDirectory, node.isExpanded)}
          <span style={nameStyle}>{node.name}</span>
        </div>

        {/* Size column */}
        <span style={sizeColumnStyle}>
          {!node.isDirectory ? formatSize(node.size) : ''}
        </span>

        {/* Date column */}
        <span style={dateColumnStyle}>
          {formatDate(node.modifiedAt)}
        </span>
      </div>

      {/* Children (if expanded) */}
      {node.isDirectory && node.isExpanded && sortedChildren.length > 0 && (
        <>
          {sortedChildren.map((child) => (
            <TreeNodeComponent
              key={child.path}
              node={child}
              depth={depth + 1}
              selected={selected}
              dragOverPath={dragOverPath}
              onSelect={onSelect}
              onToggle={onToggle}
              onOpen={onOpen}
              onContextMenu={onContextMenu}
              onDragStart={onDragStart}
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              onDrop={onDrop}
              sortKey={sortKey}
              sortDir={sortDir}
            />
          ))}
        </>
      )}
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Context Menu Component
// ═══════════════════════════════════════════════════════════════════════════

interface ContextMenuProps {
  state: ContextMenuState;
  onClose: () => void;
  onOpen: (path: string, isDirectory: boolean) => void;
  onCopyPath: (path: string) => void;
  onDelete: (path: string) => void;
}

function ContextMenu({ state, onClose, onOpen, onCopyPath, onDelete }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    if (state.show) {
      document.addEventListener('mousedown', handleClick);
    }
    return () => document.removeEventListener('mousedown', handleClick);
  }, [state.show, onClose]);

  // Close on escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    if (state.show) {
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [state.show, onClose]);

  if (!state.show || !state.node) return null;

  const { node, x, y } = state;

  return (
    <div
      ref={menuRef}
      style={{
        ...contextMenuStyle,
        left: x,
        top: y,
      }}
    >
      <div
        style={contextMenuItemStyle()}
        onClick={() => {
          onOpen(node.path, node.isDirectory);
          onClose();
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLElement).style.background = 'rgba(255, 255, 255, 0.05)';
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLElement).style.background = 'transparent';
        }}
      >
        <ExternalLink size={14} />
        Open
      </div>
      <div
        style={contextMenuItemStyle()}
        onClick={() => {
          onCopyPath(node.path);
          onClose();
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLElement).style.background = 'rgba(255, 255, 255, 0.05)';
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLElement).style.background = 'transparent';
        }}
      >
        <Copy size={14} />
        Copy Path
      </div>
      <div style={contextMenuDividerStyle} />
      <div
        style={contextMenuItemStyle(true)}
        onClick={() => {
          onDelete(node.path);
          onClose();
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLElement).style.background = 'rgba(231, 76, 60, 0.1)';
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLElement).style.background = 'transparent';
        }}
      >
        <Trash2 size={14} />
        Delete
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Main Component
// ═══════════════════════════════════════════════════════════════════════════

interface FileExplorerProps {
  windowId: string;
  onOpenFile?: (path: string) => void;
}

function FileExplorer({ windowId, onOpenFile }: FileExplorerProps) {
  const [rootPath, setRootPath] = useState('/');
  const [tree, setTree] = useState<TreeNode[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [contextMenu, setContextMenu] = useState<ContextMenuState>({
    show: false,
    x: 0,
    y: 0,
    node: null,
  });
  const [dragOverPath, setDragOverPath] = useState<string | null>(null);
  const [draggedNode, setDraggedNode] = useState<TreeNode | null>(null);

  // Load root directory
  const loadDirectory = useCallback(async (path: string) => {
    setIsLoading(true);
    try {
      const entries = await listDirectory(path);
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

  // Handle context menu
  const handleContextMenu = useCallback((e: React.MouseEvent, node: TreeNode) => {
    setContextMenu({
      show: true,
      x: e.clientX,
      y: e.clientY,
      node,
    });
  }, []);

  const handleCloseContextMenu = useCallback(() => {
    setContextMenu((prev) => ({ ...prev, show: false }));
  }, []);

  // Handle copy path
  const handleCopyPath = useCallback((path: string) => {
    navigator.clipboard.writeText(path);
  }, []);

  // Handle delete (placeholder - would call IPC)
  const handleDelete = useCallback((path: string) => {
    console.log('Delete requested:', path);
    // TODO: Call IPC to delete file
  }, []);

  // Handle drag and drop
  const handleDragStart = useCallback((e: React.DragEvent, node: TreeNode) => {
    setDraggedNode(node);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', node.path);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, node: TreeNode) => {
    e.preventDefault();
    if (node.isDirectory) {
      e.dataTransfer.dropEffect = 'move';
      setDragOverPath(node.path);
    }
  }, []);

  const handleDragLeave = useCallback(() => {
    setDragOverPath(null);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent, targetNode: TreeNode) => {
    e.preventDefault();
    setDragOverPath(null);

    if (!draggedNode || !targetNode.isDirectory || draggedNode.path === targetNode.path) {
      return;
    }

    console.log(`Move ${draggedNode.path} to ${targetNode.path}`);
    // TODO: Call IPC to move file
    setDraggedNode(null);
  }, [draggedNode]);

  // Handle refresh
  const handleRefresh = useCallback(() => {
    loadDirectory(rootPath);
  }, [rootPath, loadDirectory]);

  // Handle go home
  const handleHome = useCallback(() => {
    setRootPath('/');
  }, []);

  // Handle sort
  const handleSort = useCallback((key: SortKey) => {
    setSortKey((prevKey) => {
      if (prevKey === key) {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      } else {
        setSortDir('asc');
      }
      return key;
    });
  }, []);

  // Current path segments for breadcrumb
  const pathSegments = useMemo(() => {
    return rootPath.split('/').filter(Boolean);
  }, [rootPath]);

  // Sorted tree
  const sortedTree = useMemo(() => {
    return sortNodes(tree, sortKey, sortDir);
  }, [tree, sortKey, sortDir]);

  // Stats
  const stats = useMemo(() => {
    const count = (nodes: TreeNode[]): { files: number; folders: number } => {
      return nodes.reduce(
        (acc, node) => {
          if (node.isDirectory) {
            acc.folders++;
            if (node.children) {
              const childCounts = count(node.children);
              acc.files += childCounts.files;
              acc.folders += childCounts.folders;
            }
          } else {
            acc.files++;
          }
          return acc;
        },
        { files: 0, folders: 0 }
      );
    };
    return count(sortedTree);
  }, [sortedTree]);

  return (
    <div style={containerStyle}>
      {/* Toolbar */}
      <div style={toolbarStyle}>
        <button
          style={toolbarButtonStyle}
          onClick={handleHome}
          title="Go to root"
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = '#d4a84b';
            (e.currentTarget as HTMLElement).style.color = '#d4a84b';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = '#333';
            (e.currentTarget as HTMLElement).style.color = '#888';
          }}
        >
          <Home size={14} />
        </button>
        <button
          style={toolbarButtonStyle}
          onClick={handleRefresh}
          title="Refresh"
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = '#d4a84b';
            (e.currentTarget as HTMLElement).style.color = '#d4a84b';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = '#333';
            (e.currentTarget as HTMLElement).style.color = '#888';
          }}
        >
          <RefreshCw size={14} />
        </button>

        {/* Separator */}
        <div style={{ width: '1px', height: '20px', background: '#333' }} />

        <button
          style={toolbarButtonStyle}
          title="New File"
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = '#d4a84b';
            (e.currentTarget as HTMLElement).style.color = '#d4a84b';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = '#333';
            (e.currentTarget as HTMLElement).style.color = '#888';
          }}
        >
          <Plus size={14} />
        </button>
        <button
          style={toolbarButtonStyle}
          title="New Folder"
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = '#d4a84b';
            (e.currentTarget as HTMLElement).style.color = '#d4a84b';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = '#333';
            (e.currentTarget as HTMLElement).style.color = '#888';
          }}
        >
          <FolderPlus size={14} />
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

      {/* Column headers */}
      <div style={headerStyle}>
        <span style={{ ...chevronStyle, visibility: 'hidden' }} />
        <div
          style={headerColumnStyle(3, true)}
          onClick={() => handleSort('name')}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.color = '#d4a84b';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.color = '#666';
          }}
        >
          Name
          {sortKey === 'name' && (
            <ArrowUpDown size={12} color="#d4a84b" style={{ transform: sortDir === 'desc' ? 'scaleY(-1)' : 'none' }} />
          )}
        </div>
        <div
          style={{ ...headerColumnStyle(1, true), justifyContent: 'flex-end' }}
          onClick={() => handleSort('size')}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.color = '#d4a84b';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.color = '#666';
          }}
        >
          Size
          {sortKey === 'size' && (
            <ArrowUpDown size={12} color="#d4a84b" style={{ transform: sortDir === 'desc' ? 'scaleY(-1)' : 'none' }} />
          )}
        </div>
        <div
          style={{ ...headerColumnStyle(2, true), justifyContent: 'flex-end' }}
          onClick={() => handleSort('modifiedAt')}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.color = '#d4a84b';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.color = '#666';
          }}
        >
          Modified
          {sortKey === 'modifiedAt' && (
            <ArrowUpDown size={12} color="#d4a84b" style={{ transform: sortDir === 'desc' ? 'scaleY(-1)' : 'none' }} />
          )}
        </div>
      </div>

      {/* Tree view */}
      <div style={treeStyle}>
        {isLoading ? (
          <div style={emptyStyle}>
            <RefreshCw size={24} color="#d4a84b" className="animate-spin" />
            <span>Loading...</span>
          </div>
        ) : sortedTree.length === 0 ? (
          <div style={emptyStyle}>
            <Folder size={32} color="#666" />
            <span>Empty directory</span>
          </div>
        ) : (
          sortedTree.map((node) => (
            <TreeNodeComponent
              key={node.path}
              node={node}
              depth={0}
              selected={selected}
              dragOverPath={dragOverPath}
              onSelect={setSelected}
              onToggle={handleToggle}
              onOpen={handleOpen}
              onContextMenu={handleContextMenu}
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              sortKey={sortKey}
              sortDir={sortDir}
            />
          ))
        )}
      </div>

      {/* Status bar */}
      <div style={statusBarStyle}>
        <span>{stats.files} files, {stats.folders} folders</span>
        <span>{rootPath}</span>
      </div>

      {/* Context menu */}
      <ContextMenu
        state={contextMenu}
        onClose={handleCloseContextMenu}
        onOpen={handleOpen}
        onCopyPath={handleCopyPath}
        onDelete={handleDelete}
      />
    </div>
  );
}

export default FileExplorer;
