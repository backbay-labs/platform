/**
 * Dashboard App - Workcell status overview and metrics.
 *
 * Features:
 * - Status card: Current agent status with live indicator
 * - Current task card: Issue ID, title, progress
 * - Resource usage: CPU, Memory bars
 * - Telemetry stats: Tool calls, thoughts, errors from useAgentTelemetry
 * - Recent thoughts feed (from telemetry)
 * - Quick actions: Pause, Resume, Cancel buttons
 * - Agent info: Toolchain name, model, tokens used
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Activity,
  Clock,
  Cpu,
  HardDrive,
  Play,
  Pause,
  Zap,
  Target,
  Bot,
  Terminal as TerminalIcon,
  Brain,
  CheckCircle,
  AlertTriangle,
} from 'lucide-react';
import {
  useWorkcellState,
  getAgentAccentHue,
  getAgentName,
} from '../hooks/useWorkcellState';
import {
  useAgentTelemetry,
  formatRelativeTime,
} from '../hooks/useAgentTelemetry';
import {
  getWorkcellMetrics,
  pauseWorkcell,
  resumeWorkcell,
  type Metrics,
} from '../ipc';

// ===============================================================================
// Types
// ===============================================================================

interface DashboardProps {
  windowId: string;
}

// ===============================================================================
// Styles
// ===============================================================================

const containerStyle: React.CSSProperties = {
  width: '100%',
  height: '100%',
  display: 'grid',
  gridTemplateColumns: 'repeat(2, 1fr)',
  gridTemplateRows: 'auto auto 1fr',
  gap: '12px',
  padding: '16px',
  background: '#0c0c0c',
  color: '#e0e0e0',
  fontFamily: "'Rajdhani', sans-serif",
  overflow: 'auto',
};

const cardStyle: React.CSSProperties = {
  background: '#111',
  borderRadius: '8px',
  border: '1px solid #222',
  padding: '16px',
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
};

const cardHeaderStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '8px',
};

const cardTitleStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  fontFamily: "'Cinzel', serif",
  fontSize: '13px',
  fontWeight: 600,
  letterSpacing: '0.05em',
  textTransform: 'uppercase',
  color: '#888',
};

const statusBadgeStyle = (status: string): React.CSSProperties => {
  const colors: Record<string, { bg: string; fg: string; border: string }> = {
    running: { bg: 'rgba(76, 217, 100, 0.1)', fg: '#4cd964', border: 'rgba(76, 217, 100, 0.3)' },
    thinking: { bg: 'rgba(155, 89, 182, 0.1)', fg: '#9b59b6', border: 'rgba(155, 89, 182, 0.3)' },
    waiting: { bg: 'rgba(212, 168, 75, 0.1)', fg: '#d4a84b', border: 'rgba(212, 168, 75, 0.3)' },
    verifying: { bg: 'rgba(93, 173, 226, 0.1)', fg: '#5dade2', border: 'rgba(93, 173, 226, 0.3)' },
    completed: { bg: 'rgba(212, 168, 75, 0.1)', fg: '#d4a84b', border: 'rgba(212, 168, 75, 0.3)' },
    failed: { bg: 'rgba(231, 76, 60, 0.1)', fg: '#e74c3c', border: 'rgba(231, 76, 60, 0.3)' },
    idle: { bg: 'rgba(136, 136, 136, 0.1)', fg: '#888', border: 'rgba(136, 136, 136, 0.3)' },
    paused: { bg: 'rgba(243, 156, 18, 0.1)', fg: '#f39c12', border: 'rgba(243, 156, 18, 0.3)' },
  };
  const { bg, fg, border } = colors[status] ?? colors.idle;
  return {
    padding: '4px 10px',
    borderRadius: '12px',
    background: bg,
    border: `1px solid ${border}`,
    color: fg,
    fontSize: '11px',
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  };
};

const metricValueStyle: React.CSSProperties = {
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: '24px',
  fontWeight: 600,
  color: '#fff',
};

const metricLabelStyle: React.CSSProperties = {
  fontSize: '11px',
  color: '#666',
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
};

const progressBarContainerStyle: React.CSSProperties = {
  width: '100%',
  height: '6px',
  background: '#1a1a1a',
  borderRadius: '3px',
  overflow: 'hidden',
};

const progressBarStyle = (progress: number, color: string): React.CSSProperties => ({
  width: `${Math.min(100, Math.max(0, progress * 100))}%`,
  height: '100%',
  background: color,
  borderRadius: '3px',
  transition: 'width 0.3s ease',
});

const resourceRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '12px',
};

const resourceIconStyle: React.CSSProperties = {
  width: '32px',
  height: '32px',
  borderRadius: '6px',
  background: 'rgba(212, 168, 75, 0.1)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#d4a84b',
};

const resourceInfoStyle: React.CSSProperties = {
  flex: 1,
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
};

const resourceLabelStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  fontSize: '12px',
};

const actionButtonStyle = (variant: 'primary' | 'danger' | 'secondary'): React.CSSProperties => {
  const colors = {
    primary: { bg: 'rgba(212, 168, 75, 0.1)', border: 'rgba(212, 168, 75, 0.3)', fg: '#d4a84b' },
    danger: { bg: 'rgba(231, 76, 60, 0.1)', border: 'rgba(231, 76, 60, 0.3)', fg: '#e74c3c' },
    secondary: { bg: 'rgba(136, 136, 136, 0.1)', border: 'rgba(136, 136, 136, 0.3)', fg: '#888' },
  };
  const { bg, border, fg } = colors[variant];
  return {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    padding: '8px 14px',
    background: bg,
    border: `1px solid ${border}`,
    borderRadius: '6px',
    color: fg,
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.15s ease',
    fontFamily: "'Rajdhani', sans-serif",
    textTransform: 'uppercase',
    letterSpacing: '0.03em',
  };
};

const actionsContainerStyle: React.CSSProperties = {
  display: 'flex',
  gap: '8px',
  marginTop: '8px',
};

const thoughtsListStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
  flex: 1,
  overflow: 'auto',
};

const thoughtItemStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: '10px',
  padding: '10px',
  background: 'rgba(255, 255, 255, 0.02)',
  borderRadius: '6px',
  borderLeft: '2px solid #9b59b6',
};

const thoughtIconStyle: React.CSSProperties = {
  width: '24px',
  height: '24px',
  borderRadius: '4px',
  background: 'rgba(155, 89, 182, 0.15)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#9b59b6',
  flexShrink: 0,
};

const statsGridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(3, 1fr)',
  gap: '12px',
};

const statCardStyle = (color: string): React.CSSProperties => ({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '4px',
  padding: '12px',
  background: `${color}11`,
  borderRadius: '8px',
  border: `1px solid ${color}33`,
});

const statValueStyle = (color: string): React.CSSProperties => ({
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: '24px',
  fontWeight: 600,
  color: color,
});

const statLabelStyle: React.CSSProperties = {
  fontSize: '10px',
  color: '#666',
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
};

const agentAvatarStyle = (hue: number): React.CSSProperties => ({
  width: '48px',
  height: '48px',
  borderRadius: '12px',
  background: `oklch(0.2 0.08 ${hue})`,
  border: `2px solid oklch(0.5 0.12 ${hue})`,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
});

// ===============================================================================
// Helper Functions
// ===============================================================================

function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) {
    return `${hours}h ${minutes % 60}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  }
  return `${seconds}s`;
}

// ===============================================================================
// Dashboard Component
// ===============================================================================

function Dashboard({ windowId }: DashboardProps) {
  const workcell = useWorkcellState();
  const telemetry = useAgentTelemetry(500);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  const agentHue = getAgentAccentHue(workcell.toolchain);
  const agentName = getAgentName(workcell.toolchain);

  // Fetch metrics every 2 seconds
  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const data = await getWorkcellMetrics();
        setMetrics(data);
      } catch (err) {
        console.error('Failed to fetch metrics:', err);
      }
    };

    fetchMetrics();
    intervalRef.current = setInterval(fetchMetrics, 2000);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);

  // Handle pause/resume
  const handlePause = useCallback(async () => {
    try {
      await pauseWorkcell();
      setIsPaused(true);
    } catch (err) {
      console.error('Failed to pause workcell:', err);
    }
  }, []);

  const handleResume = useCallback(async () => {
    try {
      await resumeWorkcell();
      setIsPaused(false);
    } catch (err) {
      console.error('Failed to resume workcell:', err);
    }
  }, []);

  // Use mock data if metrics not available
  const displayMetrics: Metrics = metrics ?? {
    uptime_ms: 0,
    cpu_percent: 0,
    memory_mb: 0,
    memory_percent: 0,
    tokens_used: 0,
    tokens_limit: 100000,
    current_task: null,
    recent_activity: [],
  };

  // Get telemetry stats
  const eventCounts = telemetry.getCountByType();
  const toolCallCount = eventCounts.tool_call + eventCounts.tool_result;
  const thoughtCount = eventCounts.thought;
  const errorCount = eventCounts.error;

  // Use telemetry status or fall back to workcell status
  const status = isPaused ? 'paused' : telemetry.currentStatus !== 'idle' ? telemetry.currentStatus : workcell.status;

  return (
    <div style={containerStyle}>
      {/* Status Card */}
      <div style={cardStyle}>
        <div style={cardHeaderStyle}>
          <div style={cardTitleStyle}>
            <Activity size={14} />
            <span>Status</span>
          </div>
          <span style={statusBadgeStyle(status)}>{status}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div>
            <div style={metricValueStyle}>{formatDuration(displayMetrics.uptime_ms)}</div>
            <div style={metricLabelStyle}>Uptime</div>
          </div>
          {workcell.progress !== undefined && (
            <div style={{ flex: 1 }}>
              <div style={{ ...metricLabelStyle, marginBottom: '4px' }}>
                Progress: {Math.round(workcell.progress * 100)}%
              </div>
              <div style={progressBarContainerStyle}>
                <div style={progressBarStyle(workcell.progress, '#d4a84b')} />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Telemetry Stats Card */}
      <div style={cardStyle}>
        <div style={cardHeaderStyle}>
          <div style={cardTitleStyle}>
            <Zap size={14} />
            <span>Telemetry</span>
          </div>
          <span style={{ fontSize: '11px', color: '#666' }}>
            {telemetry.events.length} events
          </span>
        </div>
        <div style={statsGridStyle}>
          <div style={statCardStyle('#5dade2')}>
            <TerminalIcon size={16} color="#5dade2" />
            <div style={statValueStyle('#5dade2')}>{toolCallCount}</div>
            <div style={statLabelStyle}>Tool Calls</div>
          </div>
          <div style={statCardStyle('#9b59b6')}>
            <Brain size={16} color="#9b59b6" />
            <div style={statValueStyle('#9b59b6')}>{thoughtCount}</div>
            <div style={statLabelStyle}>Thoughts</div>
          </div>
          <div style={statCardStyle('#e74c3c')}>
            <AlertTriangle size={16} color="#e74c3c" />
            <div style={statValueStyle('#e74c3c')}>{errorCount}</div>
            <div style={statLabelStyle}>Errors</div>
          </div>
        </div>
      </div>

      {/* Resources Card */}
      <div style={cardStyle}>
        <div style={cardHeaderStyle}>
          <div style={cardTitleStyle}>
            <Cpu size={14} />
            <span>Resources</span>
          </div>
        </div>

        {/* CPU */}
        <div style={resourceRowStyle}>
          <div style={resourceIconStyle}>
            <Cpu size={16} />
          </div>
          <div style={resourceInfoStyle}>
            <div style={resourceLabelStyle}>
              <span style={{ color: '#888' }}>CPU</span>
              <span style={{ fontFamily: "'JetBrains Mono', monospace", color: '#fff' }}>
                {displayMetrics.cpu_percent.toFixed(1)}%
              </span>
            </div>
            <div style={progressBarContainerStyle}>
              <div style={progressBarStyle(displayMetrics.cpu_percent / 100, '#5dade2')} />
            </div>
          </div>
        </div>

        {/* Memory */}
        <div style={resourceRowStyle}>
          <div style={resourceIconStyle}>
            <HardDrive size={16} />
          </div>
          <div style={resourceInfoStyle}>
            <div style={resourceLabelStyle}>
              <span style={{ color: '#888' }}>Memory</span>
              <span style={{ fontFamily: "'JetBrains Mono', monospace", color: '#fff' }}>
                {displayMetrics.memory_mb.toFixed(0)} MB ({displayMetrics.memory_percent.toFixed(1)}%)
              </span>
            </div>
            <div style={progressBarContainerStyle}>
              <div style={progressBarStyle(displayMetrics.memory_percent / 100, '#9b59b6')} />
            </div>
          </div>
        </div>
      </div>

      {/* Agent Info Card */}
      <div style={cardStyle}>
        <div style={cardHeaderStyle}>
          <div style={cardTitleStyle}>
            <Bot size={14} />
            <span>Agent</span>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={agentAvatarStyle(agentHue)}>
            <Bot size={24} color={`oklch(0.7 0.15 ${agentHue})`} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: "'Cinzel', serif", fontSize: '16px', color: '#fff', marginBottom: '4px' }}>
              {agentName}
            </div>
            <div style={{ fontSize: '12px', color: '#666' }}>
              {workcell.toolchain.toUpperCase()} Toolchain
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '16px', marginTop: '8px' }}>
          <div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '18px', color: '#fff' }}>
              {(displayMetrics.tokens_used / 1000).toFixed(1)}k
            </div>
            <div style={metricLabelStyle}>Tokens Used</div>
          </div>
          <div>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '18px', color: '#888' }}>
              {(displayMetrics.tokens_limit / 1000).toFixed(0)}k
            </div>
            <div style={metricLabelStyle}>Token Limit</div>
          </div>
        </div>

        {/* Quick Actions */}
        <div style={actionsContainerStyle}>
          {status === 'running' || status === 'thinking' ? (
            <button
              style={actionButtonStyle('secondary')}
              onClick={handlePause}
              onMouseEnter={(e) => {
                (e.target as HTMLElement).style.background = 'rgba(136, 136, 136, 0.2)';
                (e.target as HTMLElement).style.borderColor = 'rgba(136, 136, 136, 0.5)';
              }}
              onMouseLeave={(e) => {
                (e.target as HTMLElement).style.background = 'rgba(136, 136, 136, 0.1)';
                (e.target as HTMLElement).style.borderColor = 'rgba(136, 136, 136, 0.3)';
              }}
            >
              <Pause size={12} />
              Pause
            </button>
          ) : status === 'paused' ? (
            <button
              style={actionButtonStyle('primary')}
              onClick={handleResume}
              onMouseEnter={(e) => {
                (e.target as HTMLElement).style.background = 'rgba(212, 168, 75, 0.2)';
                (e.target as HTMLElement).style.borderColor = 'rgba(212, 168, 75, 0.5)';
              }}
              onMouseLeave={(e) => {
                (e.target as HTMLElement).style.background = 'rgba(212, 168, 75, 0.1)';
                (e.target as HTMLElement).style.borderColor = 'rgba(212, 168, 75, 0.3)';
              }}
            >
              <Play size={12} />
              Resume
            </button>
          ) : null}
        </div>
      </div>

      {/* Recent Thoughts Card (spans full width) */}
      <div style={{ ...cardStyle, gridColumn: 'span 2' }}>
        <div style={cardHeaderStyle}>
          <div style={cardTitleStyle}>
            <Brain size={14} />
            <span>Recent Thoughts</span>
          </div>
          <span style={{ fontSize: '11px', color: '#666' }}>
            Last {telemetry.thoughts.length} thoughts
          </span>
        </div>
        <div style={thoughtsListStyle}>
          {telemetry.thoughts.length === 0 ? (
            <div style={{ color: '#666', fontSize: '13px', fontStyle: 'italic', textAlign: 'center', padding: '24px' }}>
              No thoughts yet - agent reasoning will appear here
            </div>
          ) : (
            telemetry.thoughts.slice(0, 5).map((thought) => (
              <div key={thought.id} style={thoughtItemStyle}>
                <div style={thoughtIconStyle}>
                  <Brain size={12} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '13px', color: '#e0e0e0', marginBottom: '2px' }}>
                    {thought.message}
                  </div>
                  {thought.confidence !== undefined && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                      <div style={{ ...progressBarContainerStyle, width: '60px', height: '4px' }}>
                        <div style={progressBarStyle(thought.confidence, '#9b59b6')} />
                      </div>
                      <span style={{ fontSize: '10px', color: '#666' }}>
                        {(thought.confidence * 100).toFixed(0)}% confidence
                      </span>
                    </div>
                  )}
                </div>
                <div style={{ fontSize: '10px', color: '#555', flexShrink: 0 }}>
                  {formatRelativeTime(thought.timestamp)}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
