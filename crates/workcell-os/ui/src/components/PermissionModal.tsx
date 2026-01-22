/**
 * Permission Modal - displays guard permission escalation requests.
 *
 * When guards detect potentially dangerous operations, they create permission
 * requests that appear in this modal for user approval.
 *
 * Features:
 * - Severity-based color coding (warning/block/critical)
 * - Four decision options (grant/deny once/session)
 * - Resource path display
 * - Pending count badge
 * - Keyboard shortcuts (g=grant once, G=grant session, d=deny once, D=deny session)
 */

import React, { useEffect } from 'react';
import {
  Shield,
  AlertTriangle,
  AlertOctagon,
  Check,
  X,
  Lock,
  Unlock,
  Clock,
} from 'lucide-react';
import {
  usePermissions,
  getSeverityColor,
  getSeverityBorderColor,
  getSeverityBgColor,
  formatGuardName,
  formatAction,
  type PermissionSeverity,
} from '../hooks/usePermissions';

// ═══════════════════════════════════════════════════════════════════════════
// Styles
// ═══════════════════════════════════════════════════════════════════════════

const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  background: 'rgba(0, 0, 0, 0.7)',
  backdropFilter: 'blur(4px)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 10000,
  animation: 'fadeIn 0.15s ease-out',
};

const modalStyle = (severity: PermissionSeverity): React.CSSProperties => ({
  background: '#0c0c0c',
  border: `1px solid ${getSeverityBorderColor(severity)}`,
  borderRadius: '12px',
  width: '90%',
  maxWidth: '500px',
  boxShadow: `0 0 40px ${getSeverityBgColor(severity)}, 0 20px 60px rgba(0, 0, 0, 0.5)`,
  animation: 'slideUp 0.2s ease-out',
  overflow: 'hidden',
});

const headerStyle = (severity: PermissionSeverity): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  gap: '12px',
  padding: '16px 20px',
  background: getSeverityBgColor(severity),
  borderBottom: `1px solid ${getSeverityBorderColor(severity)}`,
});

const iconContainerStyle = (severity: PermissionSeverity): React.CSSProperties => ({
  width: '40px',
  height: '40px',
  borderRadius: '50%',
  background: `${getSeverityColor(severity)}22`,
  border: `2px solid ${getSeverityColor(severity)}`,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: getSeverityColor(severity),
  flexShrink: 0,
});

const titleStyle: React.CSSProperties = {
  flex: 1,
};

const titleTextStyle: React.CSSProperties = {
  fontFamily: "'Cinzel', serif",
  fontSize: '16px',
  fontWeight: 600,
  color: '#e0e0e0',
  margin: 0,
};

const subtitleStyle: React.CSSProperties = {
  fontFamily: "'Rajdhani', sans-serif",
  fontSize: '12px',
  color: '#888',
  marginTop: '2px',
};

const badgeStyle = (severity: PermissionSeverity): React.CSSProperties => ({
  padding: '4px 10px',
  borderRadius: '12px',
  background: `${getSeverityColor(severity)}22`,
  color: getSeverityColor(severity),
  fontSize: '11px',
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  fontFamily: "'Rajdhani', sans-serif",
});

const bodyStyle: React.CSSProperties = {
  padding: '20px',
};

const messageStyle: React.CSSProperties = {
  fontFamily: "'Rajdhani', sans-serif",
  fontSize: '14px',
  color: '#e0e0e0',
  lineHeight: 1.6,
  marginBottom: '16px',
};

const detailsStyle: React.CSSProperties = {
  background: 'rgba(255, 255, 255, 0.03)',
  borderRadius: '8px',
  padding: '12px',
  marginBottom: '16px',
};

const detailRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: '12px',
  padding: '6px 0',
  borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
};

const detailLabelStyle: React.CSSProperties = {
  fontFamily: "'Rajdhani', sans-serif",
  fontSize: '12px',
  color: '#666',
  minWidth: '80px',
  flexShrink: 0,
};

const detailValueStyle: React.CSSProperties = {
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: '12px',
  color: '#e0e0e0',
  wordBreak: 'break-all',
};

const actionsStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: '10px',
  padding: '16px 20px',
  borderTop: '1px solid #222',
  background: '#111',
};

const buttonBaseStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '8px',
  padding: '10px 16px',
  borderRadius: '8px',
  border: 'none',
  cursor: 'pointer',
  fontFamily: "'Rajdhani', sans-serif",
  fontSize: '13px',
  fontWeight: 600,
  transition: 'all 0.15s ease',
};

const grantOnceStyle: React.CSSProperties = {
  ...buttonBaseStyle,
  background: 'rgba(212, 175, 55, 0.15)',
  color: '#D4AF37',
  border: '1px solid rgba(212, 175, 55, 0.3)',
};

const grantSessionStyle: React.CSSProperties = {
  ...buttonBaseStyle,
  background: 'rgba(76, 217, 100, 0.15)',
  color: '#4cd964',
  border: '1px solid rgba(76, 217, 100, 0.3)',
};

const denyOnceStyle: React.CSSProperties = {
  ...buttonBaseStyle,
  background: 'rgba(255, 255, 255, 0.05)',
  color: '#888',
  border: '1px solid rgba(255, 255, 255, 0.1)',
};

const denySessionStyle: React.CSSProperties = {
  ...buttonBaseStyle,
  background: 'rgba(231, 76, 60, 0.15)',
  color: '#e74c3c',
  border: '1px solid rgba(231, 76, 60, 0.3)',
};

const shortcutStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '18px',
  height: '18px',
  borderRadius: '4px',
  background: 'rgba(255, 255, 255, 0.1)',
  fontSize: '10px',
  fontFamily: "'JetBrains Mono', monospace",
  marginLeft: '6px',
};

const pendingCountStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '8px',
  padding: '8px 16px',
  background: 'rgba(255, 255, 255, 0.03)',
  borderTop: '1px solid #1a1a1a',
  fontSize: '11px',
  color: '#666',
  fontFamily: "'Rajdhani', sans-serif",
};

// ═══════════════════════════════════════════════════════════════════════════
// Helper Components
// ═══════════════════════════════════════════════════════════════════════════

function SeverityIcon({ severity }: { severity: PermissionSeverity }) {
  switch (severity) {
    case 'critical':
      return <AlertOctagon size={20} />;
    case 'block':
      return <AlertTriangle size={20} />;
    case 'warning':
    default:
      return <Shield size={20} />;
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// Main Component
// ═══════════════════════════════════════════════════════════════════════════

export interface PermissionModalProps {
  /** Optional: external visibility control */
  visible?: boolean;
  /** Optional: callback when modal closes */
  onClose?: () => void;
}

export function PermissionModal({ visible, onClose }: PermissionModalProps) {
  const {
    currentRequest,
    pendingCount,
    grantOnce,
    grantSession,
    denyOnce,
    denySession,
  } = usePermissions();

  // Keyboard shortcuts
  useEffect(() => {
    if (!currentRequest) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in an input
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      switch (e.key) {
        case 'g':
          if (!e.shiftKey) {
            e.preventDefault();
            grantOnce(currentRequest.id);
          }
          break;
        case 'G':
          e.preventDefault();
          grantSession(currentRequest.id);
          break;
        case 'd':
          if (!e.shiftKey) {
            e.preventDefault();
            denyOnce(currentRequest.id);
          }
          break;
        case 'D':
          e.preventDefault();
          denySession(currentRequest.id);
          break;
        case 'Escape':
          e.preventDefault();
          denyOnce(currentRequest.id);
          onClose?.();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentRequest, grantOnce, grantSession, denyOnce, denySession, onClose]);

  // Don't render if no request or explicitly hidden
  if (!currentRequest || visible === false) {
    return null;
  }

  const severity = currentRequest.severity;

  return (
    <div style={overlayStyle} onClick={() => denyOnce(currentRequest.id)}>
      <div style={modalStyle(severity)} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={headerStyle(severity)}>
          <div style={iconContainerStyle(severity)}>
            <SeverityIcon severity={severity} />
          </div>
          <div style={titleStyle}>
            <h3 style={titleTextStyle}>Permission Required</h3>
            <div style={subtitleStyle}>
              {formatGuardName(currentRequest.guard_name)} • {formatAction(currentRequest.action)}
            </div>
          </div>
          <span style={badgeStyle(severity)}>{severity}</span>
        </div>

        {/* Body */}
        <div style={bodyStyle}>
          <p style={messageStyle}>{currentRequest.message}</p>

          <div style={detailsStyle}>
            <div style={detailRowStyle}>
              <span style={detailLabelStyle}>Guard</span>
              <span style={detailValueStyle}>{currentRequest.guard_name}</span>
            </div>
            <div style={detailRowStyle}>
              <span style={detailLabelStyle}>Action</span>
              <span style={detailValueStyle}>{currentRequest.action}</span>
            </div>
            <div style={{ ...detailRowStyle, borderBottom: 'none' }}>
              <span style={detailLabelStyle}>Resource</span>
              <span style={detailValueStyle}>{currentRequest.resource}</span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div style={actionsStyle}>
          <button
            style={grantOnceStyle}
            onClick={() => grantOnce(currentRequest.id)}
            title="Allow this specific request (g)"
          >
            <Unlock size={14} />
            Grant Once
            <span style={shortcutStyle}>g</span>
          </button>
          <button
            style={grantSessionStyle}
            onClick={() => grantSession(currentRequest.id)}
            title="Allow all similar requests this session (G)"
          >
            <Check size={14} />
            Grant Session
            <span style={shortcutStyle}>G</span>
          </button>
          <button
            style={denyOnceStyle}
            onClick={() => denyOnce(currentRequest.id)}
            title="Deny this specific request (d)"
          >
            <Lock size={14} />
            Deny Once
            <span style={shortcutStyle}>d</span>
          </button>
          <button
            style={denySessionStyle}
            onClick={() => denySession(currentRequest.id)}
            title="Deny all similar requests this session (D)"
          >
            <X size={14} />
            Deny Session
            <span style={shortcutStyle}>D</span>
          </button>
        </div>

        {/* Pending count */}
        {pendingCount > 1 && (
          <div style={pendingCountStyle}>
            <Clock size={12} />
            <span>{pendingCount - 1} more request{pendingCount > 2 ? 's' : ''} pending</span>
          </div>
        )}
      </div>

      {/* CSS Animations */}
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}

export default PermissionModal;
