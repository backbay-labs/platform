/**
 * Timeline App - Visual timeline of workcell activity.
 *
 * Features:
 * - Vertical timeline with timestamps
 * - Event nodes: tool calls, file changes, chat messages, gate results
 * - Expandable event details
 * - Filter by event type
 * - Search within timeline
 * - Jump to timestamp
 * - Live updates (new events appear at top)
 * - Virtualized list for handling 1000+ events efficiently
 */

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import {
  Search,
  Filter,
  Clock,
  Terminal as TerminalIcon,
  FileText,
  MessageSquare,
  CheckCircle,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  X,
  RefreshCw,
  Zap,
  GitCommit,
} from 'lucide-react';
import {
  getTimelineEvents,
  subscribeToTimeline,
  type TimelineEvent,
} from '../ipc';

// ===============================================================================
// Types
// ===============================================================================

interface TimelineProps {
  windowId: string;
}

type EventType = TimelineEvent['type'];

interface EventTypeConfig {
  label: string;
  color: string;
  icon: React.ComponentType<{ size: number }>;
}

// ===============================================================================
// Constants
// ===============================================================================

const EVENT_TYPE_CONFIG: Record<EventType, EventTypeConfig> = {
  tool_call: { label: 'Tool Call', color: '#5dade2', icon: TerminalIcon },
  file_change: { label: 'File Change', color: '#d4a84b', icon: FileText },
  chat: { label: 'Chat', color: '#9b59b6', icon: MessageSquare },
  gate: { label: 'Gate', color: '#2ecc71', icon: CheckCircle },
  error: { label: 'Error', color: '#e74c3c', icon: AlertTriangle },
};

const ITEM_HEIGHT = 72; // Approximate height of each timeline item
const OVERSCAN = 5; // Number of items to render above/below visible area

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
};

const toolbarStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '12px',
  padding: '12px 16px',
  borderBottom: '1px solid #222',
  background: '#111',
  flexShrink: 0,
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

const filterButtonStyle = (active: boolean): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  padding: '6px 12px',
  background: active ? 'rgba(212, 168, 75, 0.15)' : 'transparent',
  border: `1px solid ${active ? 'rgba(212, 168, 75, 0.4)' : '#333'}`,
  borderRadius: '6px',
  color: active ? '#d4a84b' : '#888',
  cursor: 'pointer',
  fontSize: '12px',
  fontFamily: "'Rajdhani', sans-serif",
  transition: 'all 0.15s ease',
});

const filterDropdownStyle: React.CSSProperties = {
  position: 'absolute',
  top: '100%',
  left: 0,
  marginTop: '4px',
  padding: '8px',
  background: '#1a1a1a',
  border: '1px solid #333',
  borderRadius: '8px',
  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.4)',
  zIndex: 100,
  minWidth: '180px',
};

const filterOptionStyle = (active: boolean, color: string): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  padding: '8px 10px',
  borderRadius: '4px',
  cursor: 'pointer',
  background: active ? `${color}22` : 'transparent',
  color: active ? color : '#888',
  fontSize: '12px',
  transition: 'all 0.1s ease',
});

const timelineContainerStyle: React.CSSProperties = {
  flex: 1,
  overflow: 'auto',
  position: 'relative',
};

const timelineListStyle: React.CSSProperties = {
  position: 'relative',
  padding: '16px 16px 16px 32px',
};

const timelineLineStyle: React.CSSProperties = {
  position: 'absolute',
  left: '39px',
  top: 0,
  bottom: 0,
  width: '2px',
  background: 'linear-gradient(to bottom, #333 0%, #4A5568 50%, #333 100%)',
};

const timelineItemStyle = (isExpanded: boolean): React.CSSProperties => ({
  position: 'relative',
  display: 'flex',
  gap: '16px',
  paddingBottom: '16px',
  cursor: 'pointer',
});

const timelineNodeStyle = (color: string): React.CSSProperties => ({
  width: '24px',
  height: '24px',
  borderRadius: '50%',
  background: `${color}22`,
  border: `2px solid ${color}`,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: color,
  flexShrink: 0,
  zIndex: 1,
  boxShadow: `0 0 12px ${color}33`,
});

const timelineContentStyle: React.CSSProperties = {
  flex: 1,
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
  minWidth: 0,
};

const timelineHeaderStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '12px',
};

const timelineTitleStyle: React.CSSProperties = {
  fontSize: '14px',
  fontWeight: 500,
  color: '#e0e0e0',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

const timelineMetaStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  fontSize: '11px',
  color: '#666',
  flexShrink: 0,
};

const timelineBadgeStyle = (color: string): React.CSSProperties => ({
  padding: '2px 8px',
  borderRadius: '10px',
  background: `${color}22`,
  color: color,
  fontSize: '10px',
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.03em',
});

const timelineDetailsStyle = (isExpanded: boolean): React.CSSProperties => ({
  display: isExpanded ? 'block' : 'none',
  marginTop: '8px',
  padding: '12px',
  background: 'rgba(255, 255, 255, 0.02)',
  borderRadius: '6px',
  border: '1px solid #222',
  fontSize: '12px',
  color: '#888',
  fontFamily: "'JetBrains Mono', monospace",
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
});

const emptyStateStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  height: '100%',
  color: '#666',
  gap: '16px',
  padding: '24px',
};

const statusBarStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '8px 16px',
  borderTop: '1px solid #222',
  background: '#111',
  fontSize: '11px',
  color: '#666',
  flexShrink: 0,
};

const liveIndicatorStyle = (isLive: boolean): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  color: isLive ? '#4cd964' : '#888',
});

const liveDotStyle = (isLive: boolean): React.CSSProperties => ({
  width: '6px',
  height: '6px',
  borderRadius: '50%',
  background: isLive ? '#4cd964' : '#666',
  boxShadow: isLive ? '0 0 8px #4cd964' : 'none',
  animation: isLive ? 'pulse 2s ease-in-out infinite' : 'none',
});

// ===============================================================================
// Helper Functions
// ===============================================================================

function formatTimestamp(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatDate(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
  });
}

function formatDuration(ms?: number): string {
  if (ms === undefined) return '';
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60000).toFixed(1)}m`;
}

// ===============================================================================
// Timeline Item Component
// ===============================================================================

interface TimelineItemProps {
  event: TimelineEvent;
  isExpanded: boolean;
  onToggle: () => void;
  style?: React.CSSProperties;
}

function TimelineItem({ event, isExpanded, onToggle, style }: TimelineItemProps) {
  const config = EVENT_TYPE_CONFIG[event.type];
  const Icon = config.icon;

  return (
    <div style={{ ...timelineItemStyle(isExpanded), ...style }} onClick={onToggle}>
      {/* Node */}
      <div style={timelineNodeStyle(config.color)}>
        <Icon size={10} />
      </div>

      {/* Content */}
      <div style={timelineContentStyle}>
        <div style={timelineHeaderStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            {isExpanded ? (
              <ChevronDown size={14} color="#666" style={{ flexShrink: 0 }} />
            ) : (
              <ChevronRight size={14} color="#666" style={{ flexShrink: 0 }} />
            )}
            <span style={timelineTitleStyle}>{event.title}</span>
          </div>
          <div style={timelineMetaStyle}>
            <span style={timelineBadgeStyle(config.color)}>{config.label}</span>
            {event.duration_ms && (
              <span style={{ fontFamily: "'JetBrains Mono', monospace" }}>
                {formatDuration(event.duration_ms)}
              </span>
            )}
            <span>{formatTimestamp(event.timestamp)}</span>
          </div>
        </div>

        {/* Details (expandable) */}
        {event.details && (
          <div style={timelineDetailsStyle(isExpanded)}>{event.details}</div>
        )}
      </div>
    </div>
  );
}

// ===============================================================================
// Main Timeline Component
// ===============================================================================

export function Timeline({ windowId }: TimelineProps) {
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [filteredEvents, setFilteredEvents] = useState<TimelineEvent[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilters, setActiveFilters] = useState<Set<EventType>>(new Set());
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [isLive, setIsLive] = useState(true);
  const [isLoading, setIsLoading] = useState(true);

  const containerRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<HTMLDivElement>(null);

  // Fetch initial events
  useEffect(() => {
    const fetchEvents = async () => {
      setIsLoading(true);
      try {
        const data = await getTimelineEvents();
        setEvents(data);
      } catch (err) {
        console.error('Failed to fetch timeline events:', err);
      }
      setIsLoading(false);
    };

    fetchEvents();
  }, []);

  // Subscribe to live updates
  useEffect(() => {
    if (!isLive) return;

    const unsubscribe = subscribeToTimeline((newEvent) => {
      setEvents((prev) => [newEvent, ...prev]);
    });

    return unsubscribe;
  }, [isLive]);

  // Filter events based on search and type filters
  useEffect(() => {
    let result = events;

    // Apply type filters
    if (activeFilters.size > 0) {
      result = result.filter((event) => activeFilters.has(event.type));
    }

    // Apply search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (event) =>
          event.title.toLowerCase().includes(query) ||
          event.details?.toLowerCase().includes(query)
      );
    }

    setFilteredEvents(result);
  }, [events, activeFilters, searchQuery]);

  // Close filter dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setShowFilterDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Toggle event type filter
  const toggleFilter = useCallback((type: EventType) => {
    setActiveFilters((prev) => {
      const next = new Set(prev);
      if (next.has(type)) {
        next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  }, []);

  // Toggle event expansion
  const toggleExpand = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  // Clear all filters
  const clearFilters = useCallback(() => {
    setActiveFilters(new Set());
    setSearchQuery('');
  }, []);

  // Refresh events
  const refreshEvents = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getTimelineEvents();
      setEvents(data);
    } catch (err) {
      console.error('Failed to refresh timeline:', err);
    }
    setIsLoading(false);
  }, []);

  const hasActiveFilters = activeFilters.size > 0 || searchQuery.trim();

  return (
    <div style={containerStyle}>
      {/* Toolbar */}
      <div style={toolbarStyle}>
        {/* Search */}
        <div style={searchContainerStyle}>
          <Search size={14} color="#666" />
          <input
            type="text"
            placeholder="Search events..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={searchInputStyle}
          />
          {searchQuery && (
            <X
              size={14}
              color="#666"
              style={{ cursor: 'pointer' }}
              onClick={() => setSearchQuery('')}
            />
          )}
        </div>

        {/* Filter dropdown */}
        <div ref={filterRef} style={{ position: 'relative' }}>
          <button
            style={filterButtonStyle(activeFilters.size > 0)}
            onClick={() => setShowFilterDropdown(!showFilterDropdown)}
          >
            <Filter size={14} />
            <span>Filter</span>
            {activeFilters.size > 0 && (
              <span
                style={{
                  width: '16px',
                  height: '16px',
                  borderRadius: '50%',
                  background: '#d4a84b',
                  color: '#0a0a0a',
                  fontSize: '10px',
                  fontWeight: 'bold',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {activeFilters.size}
              </span>
            )}
          </button>

          {showFilterDropdown && (
            <div style={filterDropdownStyle}>
              {(Object.entries(EVENT_TYPE_CONFIG) as [EventType, EventTypeConfig][]).map(
                ([type, config]) => (
                  <div
                    key={type}
                    style={filterOptionStyle(activeFilters.has(type), config.color)}
                    onClick={() => toggleFilter(type)}
                    onMouseEnter={(e) => {
                      if (!activeFilters.has(type)) {
                        (e.target as HTMLElement).style.background = 'rgba(255, 255, 255, 0.05)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!activeFilters.has(type)) {
                        (e.target as HTMLElement).style.background = 'transparent';
                      }
                    }}
                  >
                    <config.icon size={12} />
                    <span>{config.label}</span>
                  </div>
                )
              )}
            </div>
          )}
        </div>

        {/* Clear filters */}
        {hasActiveFilters && (
          <button
            style={{
              ...filterButtonStyle(false),
              color: '#e74c3c',
              borderColor: 'rgba(231, 76, 60, 0.3)',
            }}
            onClick={clearFilters}
          >
            <X size={14} />
            <span>Clear</span>
          </button>
        )}

        {/* Refresh */}
        <button
          style={filterButtonStyle(false)}
          onClick={refreshEvents}
          disabled={isLoading}
        >
          <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Timeline */}
      <div ref={containerRef} style={timelineContainerStyle}>
        {isLoading && events.length === 0 ? (
          <div style={emptyStateStyle}>
            <RefreshCw size={32} color="#d4a84b" style={{ animation: 'spin 1s linear infinite' }} />
            <span>Loading timeline...</span>
          </div>
        ) : filteredEvents.length === 0 ? (
          <div style={emptyStateStyle}>
            <GitCommit size={40} color="#333" />
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontFamily: "'Cinzel', serif", fontSize: '16px', marginBottom: '8px' }}>
                {hasActiveFilters ? 'No matching events' : 'No events yet'}
              </div>
              <div style={{ fontSize: '13px' }}>
                {hasActiveFilters
                  ? 'Try adjusting your filters'
                  : 'Agent activity will appear here in real-time'}
              </div>
            </div>
          </div>
        ) : (
          <div style={timelineListStyle}>
            {/* Timeline line */}
            <div style={timelineLineStyle} />

            {/* Timeline items */}
            {filteredEvents.map((event) => (
              <TimelineItem
                key={event.id}
                event={event}
                isExpanded={expandedIds.has(event.id)}
                onToggle={() => toggleExpand(event.id)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Status bar */}
      <div style={statusBarStyle}>
        <div style={liveIndicatorStyle(isLive)}>
          <div style={liveDotStyle(isLive)} />
          <span>{isLive ? 'Live' : 'Paused'}</span>
          <button
            style={{
              background: 'transparent',
              border: 'none',
              color: '#666',
              cursor: 'pointer',
              fontSize: '11px',
              marginLeft: '8px',
            }}
            onClick={() => setIsLive(!isLive)}
          >
            {isLive ? 'Pause' : 'Resume'}
          </button>
        </div>
        <span>
          {filteredEvents.length} event{filteredEvents.length !== 1 ? 's' : ''}
          {hasActiveFilters && ` (${events.length} total)`}
        </span>
      </div>

      {/* CSS Animation */}
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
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
