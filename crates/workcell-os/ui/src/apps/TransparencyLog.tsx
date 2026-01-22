/**
 * Transparency Log App - Aegis security event viewer.
 *
 * Features:
 * - Timeline view of all Aegis envelope events
 * - Frame hashes with verification status
 * - Checkpoint and merkle root display
 * - Guard violation highlighting with severity badges
 * - Permission request status tracking
 * - Filter by event type and severity
 * - Copy-to-clipboard for hashes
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
  Hash,
  Shield,
  Key,
  AlertTriangle,
  AlertOctagon,
  Lock,
  CheckCircle,
  XCircle,
  Clock,
  ChevronDown,
  ChevronRight,
  X,
  Copy,
  Check,
  RefreshCw,
} from 'lucide-react';
import type { AegisEvent } from '../ipc';
import { getAegisEvents, onAegisEvent } from '../ipc';

// ===============================================================================
// Types
// ===============================================================================

interface TransparencyLogProps {
  windowId: string;
}

type EventTypeFilter = AegisEvent['type'] | 'all';
type SeverityFilter = 'all' | 'warning' | 'block' | 'critical';

interface EventTypeConfig {
  label: string;
  color: string;
  icon: React.ComponentType<{ size: number; color?: string }>;
}

// ===============================================================================
// Constants
// ===============================================================================

const EVENT_TYPE_CONFIG: Record<AegisEvent['type'], EventTypeConfig> = {
  frame: { label: 'Frame', color: '#5dade2', icon: Hash },
  checkpoint: { label: 'Checkpoint', color: '#D4AF37', icon: Key },
  guard_violation: { label: 'Violation', color: '#e74c3c', icon: AlertTriangle },
  permission_request: { label: 'Permission', color: '#9b59b6', icon: Lock },
};

const SEVERITY_COLORS: Record<string, string> = {
  warning: '#f39c12',
  block: '#e74c3c',
  critical: '#c0392b',
};

const VERIFICATION_COLORS = {
  verified: '#D4AF37',
  unverified: '#718096',
  failed: '#e74c3c',
};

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
  background: active ? 'rgba(212, 175, 55, 0.15)' : 'transparent',
  border: `1px solid ${active ? 'rgba(212, 175, 55, 0.4)' : '#333'}`,
  borderRadius: '6px',
  color: active ? '#D4AF37' : '#888',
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

const logContainerStyle: React.CSSProperties = {
  flex: 1,
  overflow: 'auto',
  position: 'relative',
};

const logListStyle: React.CSSProperties = {
  position: 'relative',
  padding: '16px 16px 16px 32px',
};

const timelineLineStyle: React.CSSProperties = {
  position: 'absolute',
  left: '39px',
  top: 0,
  bottom: 0,
  width: '2px',
  background: 'linear-gradient(to bottom, #1a1a1a 0%, #333 50%, #1a1a1a 100%)',
};

const logItemStyle = (isExpanded: boolean): React.CSSProperties => ({
  position: 'relative',
  display: 'flex',
  gap: '16px',
  paddingBottom: '16px',
  cursor: 'pointer',
});

const eventNodeStyle = (color: string): React.CSSProperties => ({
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

const eventContentStyle: React.CSSProperties = {
  flex: 1,
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
  minWidth: 0,
};

const eventHeaderStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '12px',
};

const eventTitleStyle: React.CSSProperties = {
  fontSize: '14px',
  fontWeight: 500,
  color: '#e0e0e0',
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
};

const eventMetaStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  fontSize: '11px',
  color: '#666',
  flexShrink: 0,
};

const badgeStyle = (color: string): React.CSSProperties => ({
  padding: '2px 8px',
  borderRadius: '10px',
  background: `${color}22`,
  color: color,
  fontSize: '10px',
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.03em',
});

const hashStyle: React.CSSProperties = {
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: '11px',
  color: '#718096',
  background: 'rgba(255, 255, 255, 0.03)',
  padding: '4px 8px',
  borderRadius: '4px',
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  cursor: 'pointer',
  transition: 'all 0.15s ease',
};

const hashStyleHover: React.CSSProperties = {
  ...hashStyle,
  background: 'rgba(255, 255, 255, 0.06)',
  color: '#a0aec0',
};

const verificationBadgeStyle = (status: 'verified' | 'unverified' | 'failed'): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  gap: '4px',
  padding: '2px 8px',
  borderRadius: '10px',
  background: `${VERIFICATION_COLORS[status]}22`,
  color: VERIFICATION_COLORS[status],
  fontSize: '10px',
  fontWeight: 600,
  textTransform: 'uppercase',
});

const eventDetailsStyle = (isExpanded: boolean): React.CSSProperties => ({
  display: isExpanded ? 'block' : 'none',
  marginTop: '8px',
  padding: '12px',
  background: 'rgba(255, 255, 255, 0.02)',
  borderRadius: '6px',
  border: '1px solid #222',
});

const detailRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: '12px',
  padding: '6px 0',
  borderBottom: '1px solid #1a1a1a',
  fontSize: '12px',
};

const detailLabelStyle: React.CSSProperties = {
  color: '#666',
  minWidth: '100px',
  flexShrink: 0,
};

const detailValueStyle: React.CSSProperties = {
  color: '#e0e0e0',
  fontFamily: "'JetBrains Mono', monospace",
  wordBreak: 'break-all',
};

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
  color: isLive ? '#D4AF37' : '#888',
});

const liveDotStyle = (isLive: boolean): React.CSSProperties => ({
  width: '6px',
  height: '6px',
  borderRadius: '50%',
  background: isLive ? '#D4AF37' : '#666',
  boxShadow: isLive ? '0 0 8px #D4AF37' : 'none',
  animation: isLive ? 'pulse 2s ease-in-out infinite' : 'none',
});

// ===============================================================================
// Helper Functions
// ===============================================================================

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function formatRelativeTime(iso: string): string {
  const now = Date.now();
  const then = new Date(iso).getTime();
  const diff = now - then;

  if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return `${Math.floor(diff / 86400000)}d ago`;
}

function truncateHash(hash: string, length = 8): string {
  if (hash.length <= length * 2 + 3) return hash;
  return `${hash.slice(0, length)}...${hash.slice(-length)}`;
}

function getEventTitle(event: AegisEvent): string {
  switch (event.type) {
    case 'frame':
      return `Frame #${event.frame_seq}`;
    case 'checkpoint':
      return `Checkpoint #${event.checkpoint_id}`;
    case 'guard_violation':
      return `Guard: ${event.guard_name}`;
    case 'permission_request':
      return `Permission: ${event.requested_permission}`;
  }
}

function getVerificationStatus(event: AegisEvent): 'verified' | 'unverified' | 'failed' | null {
  if (event.type === 'frame') {
    if (event.signature_valid === true) return 'verified';
    if (event.signature_valid === false) return 'failed';
    return 'unverified';
  }
  return null;
}

// ===============================================================================
// Hash Display Component
// ===============================================================================

interface HashDisplayProps {
  hash: string;
  label?: string;
}

function HashDisplay({ hash, label }: HashDisplayProps) {
  const [copied, setCopied] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const copyToClipboard = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(hash);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [hash]);

  return (
    <div
      style={isHovered ? hashStyleHover : hashStyle}
      onClick={copyToClipboard}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      title={`Click to copy: ${hash}`}
    >
      {label && <span style={{ color: '#666' }}>{label}:</span>}
      <span>{truncateHash(hash)}</span>
      {copied ? (
        <Check size={12} color="#D4AF37" />
      ) : (
        <Copy size={12} style={{ opacity: isHovered ? 1 : 0.5 }} />
      )}
    </div>
  );
}

// ===============================================================================
// Log Item Component
// ===============================================================================

interface LogItemProps {
  event: AegisEvent;
  isExpanded: boolean;
  onToggle: () => void;
}

function LogItem({ event, isExpanded, onToggle }: LogItemProps) {
  const config = EVENT_TYPE_CONFIG[event.type];
  const Icon = config.icon;
  const title = getEventTitle(event);
  const verificationStatus = getVerificationStatus(event);

  // Update relative time every 10 seconds
  const [relativeTime, setRelativeTime] = useState(() => formatRelativeTime(event.timestamp));

  useEffect(() => {
    const interval = setInterval(() => {
      setRelativeTime(formatRelativeTime(event.timestamp));
    }, 10000);
    return () => clearInterval(interval);
  }, [event.timestamp]);

  const nodeColor = event.type === 'guard_violation' && event.severity
    ? SEVERITY_COLORS[event.severity]
    : config.color;

  return (
    <div style={logItemStyle(isExpanded)} onClick={onToggle}>
      {/* Node */}
      <div style={eventNodeStyle(nodeColor)}>
        <Icon size={10} />
      </div>

      {/* Content */}
      <div style={eventContentStyle}>
        <div style={eventHeaderStyle}>
          <div style={eventTitleStyle}>
            {isExpanded ? (
              <ChevronDown size={14} color="#666" />
            ) : (
              <ChevronRight size={14} color="#666" />
            )}
            <span>{title}</span>

            {/* Verification badge for frames */}
            {verificationStatus && (
              <span style={verificationBadgeStyle(verificationStatus)}>
                {verificationStatus === 'verified' && <CheckCircle size={10} />}
                {verificationStatus === 'failed' && <XCircle size={10} />}
                {verificationStatus === 'unverified' && <Clock size={10} />}
                {verificationStatus}
              </span>
            )}

            {/* Severity badge for violations */}
            {event.type === 'guard_violation' && event.severity && (
              <span style={badgeStyle(SEVERITY_COLORS[event.severity])}>
                {event.severity === 'critical' && <AlertOctagon size={10} style={{ marginRight: 4 }} />}
                {event.severity}
              </span>
            )}

            {/* Status badge for permissions */}
            {event.type === 'permission_request' && event.status && (
              <span style={badgeStyle(
                event.status === 'granted' ? '#4cd964' :
                event.status === 'denied' ? '#e74c3c' : '#f39c12'
              )}>
                {event.status}
              </span>
            )}
          </div>

          <div style={eventMetaStyle}>
            <span style={badgeStyle(config.color)}>{config.label}</span>
            <span>{relativeTime}</span>
          </div>
        </div>

        {/* Inline hash preview for frames */}
        {event.type === 'frame' && event.sha256 && !isExpanded && (
          <HashDisplay hash={event.sha256} />
        )}

        {/* Violation message preview */}
        {event.type === 'guard_violation' && event.violation_message && !isExpanded && (
          <div style={{ fontSize: '12px', color: '#e74c3c', marginTop: '4px' }}>
            {event.violation_message}
          </div>
        )}

        {/* Expanded details */}
        <div style={eventDetailsStyle(isExpanded)}>
          {event.type === 'frame' && (
            <>
              <div style={detailRowStyle}>
                <span style={detailLabelStyle}>Sequence</span>
                <span style={detailValueStyle}>{event.frame_seq}</span>
              </div>
              {event.sha256 && (
                <div style={detailRowStyle}>
                  <span style={detailLabelStyle}>SHA-256</span>
                  <HashDisplay hash={event.sha256} />
                </div>
              )}
              <div style={detailRowStyle}>
                <span style={detailLabelStyle}>Signature</span>
                <span style={{
                  ...detailValueStyle,
                  color: event.signature_valid ? '#D4AF37' : event.signature_valid === false ? '#e74c3c' : '#666'
                }}>
                  {event.signature_valid ? 'Valid' : event.signature_valid === false ? 'Invalid' : 'Pending verification'}
                </span>
              </div>
              <div style={detailRowStyle}>
                <span style={detailLabelStyle}>Timestamp</span>
                <span style={detailValueStyle}>{event.timestamp}</span>
              </div>
            </>
          )}

          {event.type === 'checkpoint' && (
            <>
              <div style={detailRowStyle}>
                <span style={detailLabelStyle}>Checkpoint ID</span>
                <span style={detailValueStyle}>{event.checkpoint_id}</span>
              </div>
              {event.frame_range && (
                <div style={detailRowStyle}>
                  <span style={detailLabelStyle}>Frame Range</span>
                  <span style={detailValueStyle}>{event.frame_range[0]} - {event.frame_range[1]}</span>
                </div>
              )}
              {event.merkle_root && (
                <div style={detailRowStyle}>
                  <span style={detailLabelStyle}>Merkle Root</span>
                  <HashDisplay hash={event.merkle_root} />
                </div>
              )}
              <div style={detailRowStyle}>
                <span style={detailLabelStyle}>Timestamp</span>
                <span style={detailValueStyle}>{event.timestamp}</span>
              </div>
            </>
          )}

          {event.type === 'guard_violation' && (
            <>
              <div style={detailRowStyle}>
                <span style={detailLabelStyle}>Guard</span>
                <span style={detailValueStyle}>{event.guard_name}</span>
              </div>
              <div style={detailRowStyle}>
                <span style={detailLabelStyle}>Severity</span>
                <span style={badgeStyle(SEVERITY_COLORS[event.severity ?? 'warning'])}>
                  {event.severity}
                </span>
              </div>
              {event.violation_message && (
                <div style={detailRowStyle}>
                  <span style={detailLabelStyle}>Message</span>
                  <span style={{ ...detailValueStyle, color: '#e74c3c' }}>
                    {event.violation_message}
                  </span>
                </div>
              )}
              <div style={detailRowStyle}>
                <span style={detailLabelStyle}>Timestamp</span>
                <span style={detailValueStyle}>{event.timestamp}</span>
              </div>
            </>
          )}

          {event.type === 'permission_request' && (
            <>
              <div style={detailRowStyle}>
                <span style={detailLabelStyle}>Permission</span>
                <span style={detailValueStyle}>{event.requested_permission}</span>
              </div>
              <div style={detailRowStyle}>
                <span style={detailLabelStyle}>Status</span>
                <span style={badgeStyle(
                  event.status === 'granted' ? '#4cd964' :
                  event.status === 'denied' ? '#e74c3c' : '#f39c12'
                )}>
                  {event.status}
                </span>
              </div>
              <div style={detailRowStyle}>
                <span style={detailLabelStyle}>Timestamp</span>
                <span style={detailValueStyle}>{event.timestamp}</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ===============================================================================
// Main TransparencyLog Component
// ===============================================================================

function TransparencyLog({ windowId }: TransparencyLogProps) {
  const [events, setEvents] = useState<AegisEvent[]>([]);
  const [isConnected, setIsConnected] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<EventTypeFilter>('all');
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [showTypeDropdown, setShowTypeDropdown] = useState(false);
  const [showSeverityDropdown, setShowSeverityDropdown] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);

  const typeFilterRef = useRef<HTMLDivElement>(null);
  const severityFilterRef = useRef<HTMLDivElement>(null);

  // Load initial events
  useEffect(() => {
    async function loadEvents() {
      try {
        const initialEvents = await getAegisEvents();
        setEvents(initialEvents);
      } catch (error) {
        console.error('Failed to load Aegis events:', error);
      } finally {
        setIsLoading(false);
      }
    }
    loadEvents();
  }, []);

  // Subscribe to live events
  useEffect(() => {
    const unsubscribe = onAegisEvent((event) => {
      setEvents(prev => [event, ...prev]);
    });
    return unsubscribe;
  }, []);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (typeFilterRef.current && !typeFilterRef.current.contains(e.target as Node)) {
        setShowTypeDropdown(false);
      }
      if (severityFilterRef.current && !severityFilterRef.current.contains(e.target as Node)) {
        setShowSeverityDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filter events
  const filteredEvents = useMemo(() => {
    let result = events;

    // Type filter
    if (typeFilter !== 'all') {
      result = result.filter(e => e.type === typeFilter);
    }

    // Severity filter (only applies to guard_violation)
    if (severityFilter !== 'all') {
      result = result.filter(e =>
        e.type === 'guard_violation' && e.severity === severityFilter
      );
    }

    // Search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(e => {
        const title = getEventTitle(e).toLowerCase();
        const hash = (e.type === 'frame' ? e.sha256?.toLowerCase() : '') ?? '';
        const merkle = (e.type === 'checkpoint' ? e.merkle_root?.toLowerCase() : '') ?? '';
        const message = (e.type === 'guard_violation' ? e.violation_message?.toLowerCase() : '') ?? '';
        const permission = (e.type === 'permission_request' ? e.requested_permission?.toLowerCase() : '') ?? '';
        return title.includes(query) || hash.includes(query) || merkle.includes(query) ||
               message.includes(query) || permission.includes(query);
      });
    }

    return result;
  }, [events, typeFilter, severityFilter, searchQuery]);

  // Toggle event expansion
  const toggleExpand = useCallback((id: string) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  // Clear filters
  const clearFilters = useCallback(() => {
    setTypeFilter('all');
    setSeverityFilter('all');
    setSearchQuery('');
  }, []);

  // Refresh events
  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      const refreshedEvents = await getAegisEvents();
      setEvents(refreshedEvents);
    } catch (error) {
      console.error('Failed to refresh Aegis events:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const hasActiveFilters = typeFilter !== 'all' || severityFilter !== 'all' || searchQuery.trim();

  // Count events by type
  const eventCounts = useMemo(() => {
    const counts: Record<AegisEvent['type'], number> = {
      frame: 0,
      checkpoint: 0,
      guard_violation: 0,
      permission_request: 0,
    };
    events.forEach(e => counts[e.type]++);
    return counts;
  }, [events]);

  // Count violations by severity
  const violationCounts = useMemo(() => {
    const counts = { warning: 0, block: 0, critical: 0 };
    events.forEach(e => {
      if (e.type === 'guard_violation' && e.severity) {
        counts[e.severity]++;
      }
    });
    return counts;
  }, [events]);

  return (
    <div style={containerStyle}>
      {/* Toolbar */}
      <div style={toolbarStyle}>
        {/* Search */}
        <div style={searchContainerStyle}>
          <Search size={14} color="#666" />
          <input
            type="text"
            placeholder="Search events, hashes, messages..."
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

        {/* Type filter */}
        <div ref={typeFilterRef} style={{ position: 'relative' }}>
          <button
            style={filterButtonStyle(typeFilter !== 'all')}
            onClick={() => setShowTypeDropdown(!showTypeDropdown)}
          >
            <Filter size={14} />
            <span>{typeFilter === 'all' ? 'Type' : EVENT_TYPE_CONFIG[typeFilter].label}</span>
          </button>

          {showTypeDropdown && (
            <div style={filterDropdownStyle}>
              <div
                style={filterOptionStyle(typeFilter === 'all', '#D4AF37')}
                onClick={() => { setTypeFilter('all'); setShowTypeDropdown(false); }}
              >
                <span>All Types</span>
                <span style={{ marginLeft: 'auto', opacity: 0.6 }}>{events.length}</span>
              </div>
              {(Object.entries(EVENT_TYPE_CONFIG) as [AegisEvent['type'], EventTypeConfig][]).map(
                ([type, config]) => (
                  <div
                    key={type}
                    style={filterOptionStyle(typeFilter === type, config.color)}
                    onClick={() => { setTypeFilter(type); setShowTypeDropdown(false); }}
                  >
                    <config.icon size={12} />
                    <span>{config.label}</span>
                    <span style={{ marginLeft: 'auto', opacity: 0.6 }}>{eventCounts[type]}</span>
                  </div>
                )
              )}
            </div>
          )}
        </div>

        {/* Severity filter */}
        <div ref={severityFilterRef} style={{ position: 'relative' }}>
          <button
            style={filterButtonStyle(severityFilter !== 'all')}
            onClick={() => setShowSeverityDropdown(!showSeverityDropdown)}
          >
            <Shield size={14} />
            <span>{severityFilter === 'all' ? 'Severity' : severityFilter}</span>
          </button>

          {showSeverityDropdown && (
            <div style={filterDropdownStyle}>
              <div
                style={filterOptionStyle(severityFilter === 'all', '#D4AF37')}
                onClick={() => { setSeverityFilter('all'); setShowSeverityDropdown(false); }}
              >
                <span>All Severities</span>
              </div>
              {(['warning', 'block', 'critical'] as const).map(severity => (
                <div
                  key={severity}
                  style={filterOptionStyle(severityFilter === severity, SEVERITY_COLORS[severity])}
                  onClick={() => { setSeverityFilter(severity); setShowSeverityDropdown(false); }}
                >
                  {severity === 'critical' && <AlertOctagon size={12} />}
                  {severity === 'block' && <AlertTriangle size={12} />}
                  {severity === 'warning' && <AlertTriangle size={12} />}
                  <span style={{ textTransform: 'capitalize' }}>{severity}</span>
                  <span style={{ marginLeft: 'auto', opacity: 0.6 }}>{violationCounts[severity]}</span>
                </div>
              ))}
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
          onClick={refresh}
          title="Refresh events"
        >
          <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Log List */}
      <div style={logContainerStyle}>
        {isLoading ? (
          <div style={emptyStateStyle}>
            <RefreshCw size={40} color="#333" className="animate-spin" />
            <div style={{ fontFamily: "'Cinzel', serif", fontSize: '16px' }}>
              Loading events...
            </div>
          </div>
        ) : filteredEvents.length === 0 ? (
          <div style={emptyStateStyle}>
            <Shield size={40} color="#333" />
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontFamily: "'Cinzel', serif", fontSize: '16px', marginBottom: '8px' }}>
                {hasActiveFilters ? 'No matching events' : 'No security events'}
              </div>
              <div style={{ fontSize: '13px' }}>
                {hasActiveFilters
                  ? 'Try adjusting your filters'
                  : 'Aegis envelope events will appear here'}
              </div>
            </div>
          </div>
        ) : (
          <div style={logListStyle}>
            {/* Timeline line */}
            <div style={timelineLineStyle} />

            {/* Log items */}
            {filteredEvents.map(event => (
              <LogItem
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
        <div style={liveIndicatorStyle(isConnected)}>
          <div style={liveDotStyle(isConnected)} />
          <span>{isConnected ? 'Live' : 'Disconnected'}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <span>
            {filteredEvents.length} event{filteredEvents.length !== 1 ? 's' : ''}
            {hasActiveFilters && ` (${events.length} total)`}
          </span>
          {violationCounts.critical > 0 && (
            <span style={{ color: SEVERITY_COLORS.critical }}>
              {violationCounts.critical} critical
            </span>
          )}
          {violationCounts.block > 0 && (
            <span style={{ color: SEVERITY_COLORS.block }}>
              {violationCounts.block} blocked
            </span>
          )}
        </div>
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

export default TransparencyLog;
