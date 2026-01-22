/**
 * Proof Viewer App - Display workcell verification results.
 *
 * Shows quality gate results (pytest, mypy, ruff, etc.) with:
 * - Summary header with PASS/FAIL status
 * - Expandable gate details
 * - Error messages with file:line links
 * - Re-run verification button
 * - Progress indicator during verification
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle,
  XCircle,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  Clock,
  FileText,
  ExternalLink,
  Loader2,
  Shield,
  SkipForward,
} from 'lucide-react';
import { getProof, runGate, onProofUpdate, type Proof, type GateResult } from '../ipc';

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

const headerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '16px',
  padding: '16px 20px',
  borderBottom: '1px solid #333',
  background: '#111',
};

const statusBadgeStyle = (status: Proof['status']): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  padding: '8px 16px',
  borderRadius: '6px',
  fontFamily: "'Cinzel', serif",
  fontSize: '14px',
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  background: status === 'pass'
    ? 'rgba(46, 204, 113, 0.15)'
    : status === 'fail'
      ? 'rgba(231, 76, 60, 0.15)'
      : 'rgba(212, 168, 75, 0.15)',
  color: status === 'pass'
    ? '#2ecc71'
    : status === 'fail'
      ? '#e74c3c'
      : '#d4a84b',
  border: `1px solid ${status === 'pass'
    ? 'rgba(46, 204, 113, 0.3)'
    : status === 'fail'
      ? 'rgba(231, 76, 60, 0.3)'
      : 'rgba(212, 168, 75, 0.3)'}`,
});

const headerInfoStyle: React.CSSProperties = {
  flex: 1,
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
};

const timestampStyle: React.CSSProperties = {
  fontSize: '12px',
  color: '#666',
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
};

const rerunButtonStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  padding: '8px 16px',
  background: 'rgba(212, 168, 75, 0.1)',
  border: '1px solid rgba(212, 168, 75, 0.3)',
  borderRadius: '6px',
  color: '#d4a84b',
  cursor: 'pointer',
  fontSize: '13px',
  fontFamily: "'Rajdhani', sans-serif",
  transition: 'all 0.15s ease',
};

const gatesListStyle: React.CSSProperties = {
  flex: 1,
  overflowY: 'auto',
  padding: '12px',
};

const gateItemStyle = (status: GateResult['status'], isExpanded: boolean): React.CSSProperties => ({
  marginBottom: '8px',
  borderRadius: '8px',
  background: '#151515',
  border: `1px solid ${status === 'pass'
    ? 'rgba(46, 204, 113, 0.2)'
    : status === 'fail'
      ? 'rgba(231, 76, 60, 0.2)'
      : 'rgba(128, 128, 128, 0.2)'}`,
  overflow: 'hidden',
});

const gateHeaderStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '12px',
  padding: '12px 16px',
  cursor: 'pointer',
  transition: 'background 0.15s ease',
};

const gateNameStyle: React.CSSProperties = {
  flex: 1,
  fontWeight: 600,
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: '13px',
};

const gateDurationStyle: React.CSSProperties = {
  fontSize: '12px',
  color: '#666',
  fontFamily: "'JetBrains Mono', monospace",
};

const gateDetailsStyle: React.CSSProperties = {
  padding: '0 16px 16px 16px',
  borderTop: '1px solid #222',
  background: '#0a0a0a',
};

const outputStyle: React.CSSProperties = {
  marginTop: '12px',
  padding: '12px',
  background: '#050505',
  borderRadius: '4px',
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: '12px',
  lineHeight: '1.6',
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
  color: '#999',
  maxHeight: '200px',
  overflowY: 'auto',
};

const errorStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
  marginTop: '12px',
};

const errorItemStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: '10px',
  padding: '10px 12px',
  background: 'rgba(231, 76, 60, 0.08)',
  borderRadius: '4px',
  borderLeft: '3px solid #e74c3c',
};

const errorFileStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  color: '#5dade2',
  cursor: 'pointer',
  fontSize: '12px',
  fontFamily: "'JetBrains Mono', monospace",
  textDecoration: 'none',
};

const errorMessageStyle: React.CSSProperties = {
  flex: 1,
  fontSize: '13px',
  color: '#e74c3c',
  lineHeight: '1.4',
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

const progressBarContainerStyle: React.CSSProperties = {
  width: '100%',
  height: '3px',
  background: '#222',
  overflow: 'hidden',
};

const progressBarStyle = (progress: number): React.CSSProperties => ({
  height: '100%',
  width: `${progress * 100}%`,
  background: 'linear-gradient(90deg, #d4a84b, #e5ba5c)',
  transition: 'width 0.3s ease',
});

const summaryRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '16px',
  padding: '12px 20px',
  background: '#0a0a0a',
  borderBottom: '1px solid #222',
  fontSize: '13px',
};

const summaryStatStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
};

// ===============================================================================
// Status Icon Component
// ===============================================================================

function StatusIcon({ status, size = 18 }: { status: 'pass' | 'fail' | 'skip' | 'running'; size?: number }) {
  switch (status) {
    case 'pass':
      return <CheckCircle size={size} color="#2ecc71" />;
    case 'fail':
      return <XCircle size={size} color="#e74c3c" />;
    case 'skip':
      return <SkipForward size={size} color="#888" />;
    case 'running':
      return <Loader2 size={size} color="#d4a84b" className="animate-spin" />;
    default:
      return <AlertTriangle size={size} color="#f39c12" />;
  }
}

// ===============================================================================
// Gate Item Component
// ===============================================================================

interface GateItemProps {
  gate: GateResult;
  onFileClick?: (file: string, line: number) => void;
  onRerun?: (gateName: string) => void;
}

function GateItem({ gate, onFileClick, onRerun }: GateItemProps) {
  const [isExpanded, setIsExpanded] = useState(gate.status === 'fail');

  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  const hasDetails = gate.output || (gate.errors && gate.errors.length > 0);

  return (
    <div style={gateItemStyle(gate.status, isExpanded)}>
      <div
        style={gateHeaderStyle}
        onClick={() => hasDetails && setIsExpanded(!isExpanded)}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLElement).style.background = 'rgba(255, 255, 255, 0.02)';
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLElement).style.background = 'transparent';
        }}
      >
        <StatusIcon status={gate.status} size={18} />
        <span style={gateNameStyle}>{gate.name}</span>
        <span style={gateDurationStyle}>{formatDuration(gate.duration_ms)}</span>
        {hasDetails && (
          <span style={{ color: '#666' }}>
            {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </span>
        )}
      </div>

      {isExpanded && hasDetails && (
        <div style={gateDetailsStyle}>
          {/* Errors with file links */}
          {gate.errors && gate.errors.length > 0 && (
            <div style={errorStyle}>
              {gate.errors.map((err, i) => (
                <div key={i} style={errorItemStyle}>
                  <a
                    style={errorFileStyle}
                    onClick={() => onFileClick?.(err.file, err.line)}
                  >
                    <FileText size={14} />
                    {err.file}:{err.line}
                    <ExternalLink size={12} />
                  </a>
                  <span style={errorMessageStyle}>{err.message}</span>
                </div>
              ))}
            </div>
          )}

          {/* Raw output */}
          {gate.output && (
            <div style={outputStyle}>{gate.output}</div>
          )}
        </div>
      )}
    </div>
  );
}

// ===============================================================================
// Main Component
// ===============================================================================

interface ProofViewerProps {
  windowId: string;
  proofPath?: string;
  onFileClick?: (file: string, line: number) => void;
}

function ProofViewer({ windowId, proofPath, onFileClick }: ProofViewerProps) {
  const [proof, setProof] = useState<Proof | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRerunning, setIsRerunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load proof data
  const loadProof = useCallback(async () => {
    if (!proofPath) return;

    setIsLoading(true);
    setError(null);
    try {
      const data = await getProof(proofPath);
      setProof(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load proof');
    } finally {
      setIsLoading(false);
    }
  }, [proofPath]);

  // Initial load
  useEffect(() => {
    loadProof();
  }, [loadProof]);

  // Subscribe to proof updates
  useEffect(() => {
    const unsubscribe = onProofUpdate((update) => {
      if (update.path === proofPath) {
        setProof(update.proof);
      }
    });
    return unsubscribe;
  }, [proofPath]);

  // Re-run all gates
  const handleRerunAll = useCallback(async () => {
    setIsRerunning(true);
    try {
      await runGate('all');
      // Reload proof after re-run
      await loadProof();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to re-run gates');
    } finally {
      setIsRerunning(false);
    }
  }, [loadProof]);

  // Format timestamp
  const formatTimestamp = (timestamp: string) => {
    try {
      const date = new Date(timestamp);
      return date.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return timestamp;
    }
  };

  // Compute summary stats
  const summary = proof?.gates ? {
    passed: proof.gates.filter(g => g.status === 'pass').length,
    failed: proof.gates.filter(g => g.status === 'fail').length,
    skipped: proof.gates.filter(g => g.status === 'skip').length,
    total: proof.gates.length,
  } : null;

  // Loading state
  if (isLoading) {
    return (
      <div style={containerStyle}>
        <div style={emptyStateStyle}>
          <Loader2 size={32} color="#d4a84b" className="animate-spin" />
          <span>Loading verification results...</span>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div style={containerStyle}>
        <div style={emptyStateStyle}>
          <XCircle size={32} color="#e74c3c" />
          <span>{error}</span>
          <button
            style={rerunButtonStyle}
            onClick={loadProof}
          >
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      </div>
    );
  }

  // Empty state
  if (!proof) {
    return (
      <div style={containerStyle}>
        <div style={emptyStateStyle}>
          <Shield size={40} color="#333" />
          <div>
            <div style={{ fontFamily: "'Cinzel', serif", fontSize: '16px', marginBottom: '8px' }}>
              No Proof Data
            </div>
            <div style={{ fontSize: '13px' }}>
              Run quality gates to generate verification results.
            </div>
          </div>
          <button
            style={rerunButtonStyle}
            onClick={handleRerunAll}
            disabled={isRerunning}
          >
            {isRerunning ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                Running...
              </>
            ) : (
              <>
                <RefreshCw size={14} />
                Run Gates
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={containerStyle}>
      {/* Progress bar for running state */}
      {proof.status === 'running' && (
        <div style={progressBarContainerStyle}>
          <div style={progressBarStyle(0.5)} />
        </div>
      )}

      {/* Header */}
      <div style={headerStyle}>
        <div style={statusBadgeStyle(proof.status)}>
          <StatusIcon status={proof.status === 'running' ? 'running' : proof.status} size={16} />
          {proof.status === 'running' ? 'Running' : proof.status === 'pass' ? 'Passed' : 'Failed'}
        </div>

        <div style={headerInfoStyle}>
          <div style={timestampStyle}>
            <Clock size={12} />
            {formatTimestamp(proof.timestamp)}
          </div>
        </div>

        <button
          style={rerunButtonStyle}
          onClick={handleRerunAll}
          disabled={isRerunning || proof.status === 'running'}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.background = 'rgba(212, 168, 75, 0.2)';
            (e.currentTarget as HTMLElement).style.borderColor = '#d4a84b';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.background = 'rgba(212, 168, 75, 0.1)';
            (e.currentTarget as HTMLElement).style.borderColor = 'rgba(212, 168, 75, 0.3)';
          }}
        >
          {isRerunning || proof.status === 'running' ? (
            <>
              <Loader2 size={14} className="animate-spin" />
              Running...
            </>
          ) : (
            <>
              <RefreshCw size={14} />
              Re-run
            </>
          )}
        </button>
      </div>

      {/* Summary row */}
      {summary && (
        <div style={summaryRowStyle}>
          <div style={summaryStatStyle}>
            <CheckCircle size={14} color="#2ecc71" />
            <span>{summary.passed} passed</span>
          </div>
          <div style={summaryStatStyle}>
            <XCircle size={14} color="#e74c3c" />
            <span>{summary.failed} failed</span>
          </div>
          {summary.skipped > 0 && (
            <div style={summaryStatStyle}>
              <SkipForward size={14} color="#888" />
              <span>{summary.skipped} skipped</span>
            </div>
          )}
          <div style={{ flex: 1 }} />
          <span style={{ color: '#666' }}>{summary.total} gates total</span>
        </div>
      )}

      {/* Gates list */}
      <div style={gatesListStyle}>
        {proof.gates.map((gate, index) => (
          <GateItem
            key={`${gate.name}-${index}`}
            gate={gate}
            onFileClick={onFileClick}
          />
        ))}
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

export default ProofViewer;
