/**
 * Artifacts Browser App - Browse and preview workcell artifacts.
 *
 * Features:
 * - Grid and list view toggle
 * - Filter by artifact type
 * - Thumbnail previews for images
 * - Preview panel for selected artifact
 * - Artifact metadata display
 * - Download/export functionality
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Grid3X3,
  List,
  Image,
  FileJson,
  FileText,
  File,
  Box,
  Download,
  RefreshCw,
  Search,
  X,
  ChevronRight,
  Clock,
  HardDrive,
  Filter,
  Loader2,
  Package,
  Eye,
  FileCode,
} from 'lucide-react';
import { listArtifacts, getArtifactPreview, type Artifact } from '../ipc';

// ===============================================================================
// Types
// ===============================================================================

type ViewMode = 'grid' | 'list';
type ArtifactType = 'all' | 'image' | 'model' | 'json' | 'log' | 'other';

// ===============================================================================
// Styles
// ===============================================================================

const containerStyle: React.CSSProperties = {
  width: '100%',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  background: '#0c0c0c',
  color: '#e0e0e0',
  fontFamily: "'Rajdhani', sans-serif",
  fontSize: '14px',
};

const toolbarStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '12px',
  padding: '12px 16px',
  borderBottom: '1px solid #333',
  background: '#111',
};

const searchContainerStyle: React.CSSProperties = {
  flex: 1,
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  padding: '8px 12px',
  background: '#1a1a1a',
  borderRadius: '6px',
  border: '1px solid #333',
};

const searchInputStyle: React.CSSProperties = {
  flex: 1,
  background: 'transparent',
  border: 'none',
  outline: 'none',
  color: '#e0e0e0',
  fontSize: '13px',
  fontFamily: "'Rajdhani', sans-serif",
};

const toolbarButtonStyle = (active?: boolean): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '32px',
  height: '32px',
  background: active ? 'rgba(212, 168, 75, 0.15)' : 'transparent',
  border: `1px solid ${active ? '#d4a84b' : '#333'}`,
  borderRadius: '6px',
  color: active ? '#d4a84b' : '#888',
  cursor: 'pointer',
  transition: 'all 0.15s ease',
});

const filterDropdownStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  padding: '8px 12px',
  background: '#1a1a1a',
  border: '1px solid #333',
  borderRadius: '6px',
  color: '#888',
  cursor: 'pointer',
  fontSize: '13px',
};

const mainAreaStyle: React.CSSProperties = {
  flex: 1,
  display: 'flex',
  overflow: 'hidden',
};

const artifactsAreaStyle: React.CSSProperties = {
  flex: 1,
  overflowY: 'auto',
  padding: '16px',
};

const gridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
  gap: '12px',
};

const listStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
};

const gridItemStyle = (selected: boolean): React.CSSProperties => ({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  padding: '12px',
  background: selected ? 'rgba(212, 168, 75, 0.1)' : '#151515',
  border: `1px solid ${selected ? '#d4a84b' : '#222'}`,
  borderRadius: '8px',
  cursor: 'pointer',
  transition: 'all 0.15s ease',
});

const gridThumbnailStyle: React.CSSProperties = {
  width: '80px',
  height: '80px',
  borderRadius: '6px',
  background: '#0a0a0a',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  marginBottom: '8px',
  overflow: 'hidden',
};

const gridNameStyle: React.CSSProperties = {
  fontSize: '12px',
  textAlign: 'center',
  wordBreak: 'break-word',
  lineHeight: '1.3',
  maxHeight: '2.6em',
  overflow: 'hidden',
  fontFamily: "'JetBrains Mono', monospace",
};

const gridSizeStyle: React.CSSProperties = {
  fontSize: '10px',
  color: '#666',
  marginTop: '4px',
};

const listItemStyle = (selected: boolean): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  gap: '12px',
  padding: '10px 14px',
  background: selected ? 'rgba(212, 168, 75, 0.1)' : 'transparent',
  borderLeft: selected ? '2px solid #d4a84b' : '2px solid transparent',
  cursor: 'pointer',
  transition: 'all 0.1s ease',
});

const listIconStyle: React.CSSProperties = {
  width: '32px',
  height: '32px',
  borderRadius: '4px',
  background: '#151515',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
};

const listInfoStyle: React.CSSProperties = {
  flex: 1,
  minWidth: 0,
};

const listNameStyle: React.CSSProperties = {
  fontSize: '13px',
  fontFamily: "'JetBrains Mono', monospace",
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
};

const listMetaStyle: React.CSSProperties = {
  display: 'flex',
  gap: '16px',
  fontSize: '11px',
  color: '#666',
  marginTop: '2px',
};

const previewPanelStyle = (visible: boolean): React.CSSProperties => ({
  width: visible ? '320px' : '0',
  borderLeft: visible ? '1px solid #333' : 'none',
  background: '#111',
  overflow: 'hidden',
  transition: 'width 0.2s ease',
  display: 'flex',
  flexDirection: 'column',
});

const previewHeaderStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '12px 16px',
  borderBottom: '1px solid #222',
};

const previewTitleStyle: React.CSSProperties = {
  fontFamily: "'Cinzel', serif",
  fontSize: '14px',
  fontWeight: 600,
};

const previewContentStyle: React.CSSProperties = {
  flex: 1,
  overflowY: 'auto',
  padding: '16px',
};

const previewImageStyle: React.CSSProperties = {
  width: '100%',
  maxHeight: '200px',
  objectFit: 'contain',
  borderRadius: '6px',
  background: '#0a0a0a',
};

const previewTextStyle: React.CSSProperties = {
  padding: '12px',
  background: '#0a0a0a',
  borderRadius: '6px',
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: '11px',
  lineHeight: '1.5',
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
  maxHeight: '300px',
  overflowY: 'auto',
  color: '#999',
};

const previewMetaStyle: React.CSSProperties = {
  marginTop: '16px',
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
};

const previewMetaRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  fontSize: '12px',
  color: '#888',
};

const downloadButtonStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '8px',
  width: '100%',
  padding: '10px 16px',
  marginTop: '16px',
  background: 'rgba(212, 168, 75, 0.1)',
  border: '1px solid rgba(212, 168, 75, 0.3)',
  borderRadius: '6px',
  color: '#d4a84b',
  cursor: 'pointer',
  fontSize: '13px',
  fontFamily: "'Rajdhani', sans-serif",
  transition: 'all 0.15s ease',
};

const emptyStateStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  height: '100%',
  color: '#666',
  gap: '16px',
  textAlign: 'center',
  padding: '24px',
};

const filterMenuStyle: React.CSSProperties = {
  position: 'absolute',
  top: '100%',
  left: 0,
  marginTop: '4px',
  background: '#1a1a1a',
  border: '1px solid #333',
  borderRadius: '6px',
  padding: '4px',
  zIndex: 1000,
  minWidth: '120px',
};

const filterOptionStyle = (active: boolean): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  padding: '8px 12px',
  borderRadius: '4px',
  cursor: 'pointer',
  background: active ? 'rgba(212, 168, 75, 0.15)' : 'transparent',
  color: active ? '#d4a84b' : '#888',
});

// ===============================================================================
// Helpers
// ===============================================================================

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getArtifactType(artifact: Artifact): ArtifactType {
  const ext = artifact.name.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'gif':
    case 'webp':
    case 'svg':
      return 'image';
    case 'glb':
    case 'gltf':
    case 'obj':
    case 'fbx':
    case 'blend':
      return 'model';
    case 'json':
      return 'json';
    case 'log':
    case 'txt':
      return 'log';
    default:
      return 'other';
  }
}

function getArtifactIcon(artifact: Artifact, size = 20) {
  const type = getArtifactType(artifact);
  switch (type) {
    case 'image':
      return <Image size={size} color="#9b59b6" />;
    case 'model':
      return <Box size={size} color="#3498db" />;
    case 'json':
      return <FileJson size={size} color="#f39c12" />;
    case 'log':
      return <FileText size={size} color="#888" />;
    default:
      return <File size={size} color="#666" />;
  }
}

function getFilterIcon(type: ArtifactType, size = 14) {
  switch (type) {
    case 'image':
      return <Image size={size} />;
    case 'model':
      return <Box size={size} />;
    case 'json':
      return <FileJson size={size} />;
    case 'log':
      return <FileText size={size} />;
    case 'other':
      return <File size={size} />;
    default:
      return <Filter size={size} />;
  }
}

function getFilterLabel(type: ArtifactType): string {
  switch (type) {
    case 'all':
      return 'All Types';
    case 'image':
      return 'Images';
    case 'model':
      return '3D Models';
    case 'json':
      return 'JSON';
    case 'log':
      return 'Logs';
    case 'other':
      return 'Other';
  }
}

// ===============================================================================
// Grid Item Component
// ===============================================================================

interface ArtifactGridItemProps {
  artifact: Artifact;
  selected: boolean;
  onClick: () => void;
  onDoubleClick: () => void;
}

function ArtifactGridItem({ artifact, selected, onClick, onDoubleClick }: ArtifactGridItemProps) {
  const [thumbnail, setThumbnail] = useState<string | null>(null);
  const isImage = getArtifactType(artifact) === 'image';

  useEffect(() => {
    if (isImage) {
      getArtifactPreview(artifact.path).then(setThumbnail).catch(() => setThumbnail(null));
    }
  }, [artifact.path, isImage]);

  return (
    <div
      style={gridItemStyle(selected)}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onMouseEnter={(e) => {
        if (!selected) {
          (e.currentTarget as HTMLElement).style.borderColor = '#444';
          (e.currentTarget as HTMLElement).style.background = '#1a1a1a';
        }
      }}
      onMouseLeave={(e) => {
        if (!selected) {
          (e.currentTarget as HTMLElement).style.borderColor = '#222';
          (e.currentTarget as HTMLElement).style.background = '#151515';
        }
      }}
    >
      <div style={gridThumbnailStyle}>
        {thumbnail ? (
          <img
            src={`data:image/png;base64,${thumbnail}`}
            alt={artifact.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          getArtifactIcon(artifact, 32)
        )}
      </div>
      <div style={gridNameStyle}>{artifact.name}</div>
      <div style={gridSizeStyle}>{formatSize(artifact.size)}</div>
    </div>
  );
}

// ===============================================================================
// List Item Component
// ===============================================================================

interface ArtifactListItemProps {
  artifact: Artifact;
  selected: boolean;
  onClick: () => void;
  onDoubleClick: () => void;
}

function ArtifactListItem({ artifact, selected, onClick, onDoubleClick }: ArtifactListItemProps) {
  return (
    <div
      style={listItemStyle(selected)}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onMouseEnter={(e) => {
        if (!selected) {
          (e.currentTarget as HTMLElement).style.background = 'rgba(255, 255, 255, 0.02)';
        }
      }}
      onMouseLeave={(e) => {
        if (!selected) {
          (e.currentTarget as HTMLElement).style.background = 'transparent';
        }
      }}
    >
      <div style={listIconStyle}>{getArtifactIcon(artifact, 18)}</div>
      <div style={listInfoStyle}>
        <div style={listNameStyle}>{artifact.name}</div>
        <div style={listMetaStyle}>
          <span>{formatSize(artifact.size)}</span>
          <span>{formatTimestamp(artifact.modifiedAt)}</span>
        </div>
      </div>
      <ChevronRight size={16} color="#444" />
    </div>
  );
}

// ===============================================================================
// Preview Panel Component
// ===============================================================================

interface PreviewPanelProps {
  artifact: Artifact | null;
  onClose: () => void;
  onDownload: (artifact: Artifact) => void;
}

function PreviewPanel({ artifact, onClose, onDownload }: PreviewPanelProps) {
  const [preview, setPreview] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!artifact) {
      setPreview(null);
      return;
    }

    setIsLoading(true);
    getArtifactPreview(artifact.path)
      .then(setPreview)
      .catch(() => setPreview(null))
      .finally(() => setIsLoading(false));
  }, [artifact?.path]);

  if (!artifact) return null;

  const type = getArtifactType(artifact);
  const isImage = type === 'image';
  const isText = type === 'json' || type === 'log';

  return (
    <div style={previewPanelStyle(!!artifact)}>
      <div style={previewHeaderStyle}>
        <span style={previewTitleStyle}>Preview</span>
        <button
          style={{
            background: 'transparent',
            border: 'none',
            color: '#666',
            cursor: 'pointer',
            padding: '4px',
          }}
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </div>

      <div style={previewContentStyle}>
        {/* Preview content */}
        {isLoading ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '200px' }}>
            <Loader2 size={24} color="#d4a84b" className="animate-spin" />
          </div>
        ) : isImage && preview ? (
          <img
            src={`data:image/png;base64,${preview}`}
            alt={artifact.name}
            style={previewImageStyle}
          />
        ) : isText && preview ? (
          <div style={previewTextStyle}>
            {type === 'json' ? JSON.stringify(JSON.parse(atob(preview)), null, 2) : atob(preview)}
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              height: '200px',
              gap: '12px',
              color: '#666',
            }}
          >
            {getArtifactIcon(artifact, 48)}
            <span style={{ fontSize: '12px' }}>Preview not available</span>
          </div>
        )}

        {/* Metadata */}
        <div style={previewMetaStyle}>
          <div style={previewMetaRowStyle}>
            <FileCode size={14} />
            <span style={{ fontFamily: "'JetBrains Mono', monospace", color: '#e0e0e0' }}>
              {artifact.name}
            </span>
          </div>
          <div style={previewMetaRowStyle}>
            <HardDrive size={14} />
            <span>{formatSize(artifact.size)}</span>
          </div>
          <div style={previewMetaRowStyle}>
            <Clock size={14} />
            <span>{formatTimestamp(artifact.modifiedAt)}</span>
          </div>
          <div style={previewMetaRowStyle}>
            <Eye size={14} />
            <span>{artifact.path}</span>
          </div>
        </div>

        {/* Download button */}
        <button
          style={downloadButtonStyle}
          onClick={() => onDownload(artifact)}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.background = 'rgba(212, 168, 75, 0.2)';
            (e.currentTarget as HTMLElement).style.borderColor = '#d4a84b';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.background = 'rgba(212, 168, 75, 0.1)';
            (e.currentTarget as HTMLElement).style.borderColor = 'rgba(212, 168, 75, 0.3)';
          }}
        >
          <Download size={14} />
          Export Artifact
        </button>
      </div>

      {/* CSS Animation */}
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-spin {
          animation: spin 1s linear infinite;
        }
      `}</style>
    </div>
  );
}

// ===============================================================================
// Main Component
// ===============================================================================

interface ArtifactsBrowserProps {
  windowId: string;
  artifactsPath?: string;
  onOpenFile?: (path: string) => void;
}

function ArtifactsBrowser({ windowId, artifactsPath, onOpenFile }: ArtifactsBrowserProps) {
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [filterType, setFilterType] = useState<ArtifactType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selected, setSelected] = useState<Artifact | null>(null);
  const [showFilterMenu, setShowFilterMenu] = useState(false);

  // Load artifacts
  const loadArtifacts = useCallback(async () => {
    if (!artifactsPath) return;

    setIsLoading(true);
    setError(null);
    try {
      const data = await listArtifacts(artifactsPath);
      setArtifacts(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load artifacts');
    } finally {
      setIsLoading(false);
    }
  }, [artifactsPath]);

  // Initial load
  useEffect(() => {
    loadArtifacts();
  }, [loadArtifacts]);

  // Filtered and searched artifacts
  const filteredArtifacts = useMemo(() => {
    let result = artifacts;

    // Filter by type
    if (filterType !== 'all') {
      result = result.filter((a) => getArtifactType(a) === filterType);
    }

    // Filter by search
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter((a) => a.name.toLowerCase().includes(query));
    }

    return result;
  }, [artifacts, filterType, searchQuery]);

  // Handle artifact selection
  const handleSelect = useCallback((artifact: Artifact) => {
    setSelected(artifact);
  }, []);

  // Handle artifact open
  const handleOpen = useCallback((artifact: Artifact) => {
    onOpenFile?.(artifact.path);
  }, [onOpenFile]);

  // Handle download
  const handleDownload = useCallback((artifact: Artifact) => {
    // TODO: Implement via IPC
    console.log('Download:', artifact.path);
  }, []);

  // Handle refresh
  const handleRefresh = useCallback(() => {
    loadArtifacts();
  }, [loadArtifacts]);

  // Loading state
  if (isLoading) {
    return (
      <div style={containerStyle}>
        <div style={emptyStateStyle}>
          <Loader2 size={32} color="#d4a84b" className="animate-spin" />
          <span>Loading artifacts...</span>
        </div>
        <style>{`
          @keyframes spin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
          .animate-spin {
            animation: spin 1s linear infinite;
          }
        `}</style>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div style={containerStyle}>
        <div style={emptyStateStyle}>
          <Package size={32} color="#e74c3c" />
          <span>{error}</span>
          <button
            style={downloadButtonStyle}
            onClick={loadArtifacts}
          >
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={containerStyle}>
      {/* Toolbar */}
      <div style={toolbarStyle}>
        {/* Search */}
        <div style={searchContainerStyle}>
          <Search size={14} color="#666" />
          <input
            type="text"
            placeholder="Search artifacts..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={searchInputStyle}
          />
          {searchQuery && (
            <button
              style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 0 }}
              onClick={() => setSearchQuery('')}
            >
              <X size={14} color="#666" />
            </button>
          )}
        </div>

        {/* Filter dropdown */}
        <div style={{ position: 'relative' }}>
          <button
            style={filterDropdownStyle}
            onClick={() => setShowFilterMenu(!showFilterMenu)}
          >
            {getFilterIcon(filterType)}
            <span>{getFilterLabel(filterType)}</span>
            <ChevronRight
              size={12}
              style={{ transform: showFilterMenu ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' }}
            />
          </button>
          {showFilterMenu && (
            <div style={filterMenuStyle}>
              {(['all', 'image', 'model', 'json', 'log', 'other'] as ArtifactType[]).map((type) => (
                <div
                  key={type}
                  style={filterOptionStyle(filterType === type)}
                  onClick={() => {
                    setFilterType(type);
                    setShowFilterMenu(false);
                  }}
                >
                  {getFilterIcon(type)}
                  <span>{getFilterLabel(type)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* View mode toggle */}
        <button
          style={toolbarButtonStyle(viewMode === 'grid')}
          onClick={() => setViewMode('grid')}
          title="Grid view"
        >
          <Grid3X3 size={16} />
        </button>
        <button
          style={toolbarButtonStyle(viewMode === 'list')}
          onClick={() => setViewMode('list')}
          title="List view"
        >
          <List size={16} />
        </button>

        {/* Refresh */}
        <button
          style={toolbarButtonStyle()}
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
          <RefreshCw size={16} />
        </button>
      </div>

      {/* Main content area */}
      <div style={mainAreaStyle}>
        {/* Artifacts grid/list */}
        <div style={artifactsAreaStyle}>
          {filteredArtifacts.length === 0 ? (
            <div style={emptyStateStyle}>
              <Package size={40} color="#333" />
              <div>
                <div style={{ fontFamily: "'Cinzel', serif", fontSize: '16px', marginBottom: '8px' }}>
                  No Artifacts Found
                </div>
                <div style={{ fontSize: '13px' }}>
                  {searchQuery || filterType !== 'all'
                    ? 'Try adjusting your search or filter.'
                    : 'Run the workcell to generate artifacts.'}
                </div>
              </div>
            </div>
          ) : viewMode === 'grid' ? (
            <div style={gridStyle}>
              {filteredArtifacts.map((artifact) => (
                <ArtifactGridItem
                  key={artifact.path}
                  artifact={artifact}
                  selected={selected?.path === artifact.path}
                  onClick={() => handleSelect(artifact)}
                  onDoubleClick={() => handleOpen(artifact)}
                />
              ))}
            </div>
          ) : (
            <div style={listStyle}>
              {filteredArtifacts.map((artifact) => (
                <ArtifactListItem
                  key={artifact.path}
                  artifact={artifact}
                  selected={selected?.path === artifact.path}
                  onClick={() => handleSelect(artifact)}
                  onDoubleClick={() => handleOpen(artifact)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Preview panel */}
        <PreviewPanel
          artifact={selected}
          onClose={() => setSelected(null)}
          onDownload={handleDownload}
        />
      </div>

      {/* CSS Animation */}
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-spin {
          animation: spin 1s linear infinite;
        }
      `}</style>
    </div>
  );
}

export default ArtifactsBrowser;
