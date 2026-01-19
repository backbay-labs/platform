'use client';

/**
 * Signal Badges Component
 *
 * Displays signal chips for nodes at L1+ disclosure levels.
 * See: docs/specs/backbay/lens-console-primitives.md
 */

import { Html } from '@react-three/drei';
import React, { useMemo } from 'react';
import type { SignalMap, NodeStatus, DisclosureLayer } from '@/types/primitives';
import { STATUS_COLORS, urgencyToColor } from '@/lib/signals';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface SignalBadgesProps {
  signals: SignalMap;
  status?: NodeStatus;
  disclosureLayer: DisclosureLayer;
  /** Position offset from node center */
  offset?: [number, number, number];
  /** Which signals to show (defaults to auto-select based on values) */
  showSignals?: Array<keyof SignalMap>;
  /** HTML portal ref for rendering */
  htmlPortal?: React.RefObject<HTMLDivElement>;
}

interface BadgeInfo {
  key: string;
  label: string;
  value: number;
  color: string;
  priority: number;
}

// -----------------------------------------------------------------------------
// Styles
// -----------------------------------------------------------------------------

const containerStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '4px',
  pointerEvents: 'none',
};

const badgeRowStyle: React.CSSProperties = {
  display: 'flex',
  gap: '4px',
  justifyContent: 'center',
};

const badgeStyle = (color: string): React.CSSProperties => ({
  padding: '2px 6px',
  borderRadius: '8px',
  border: `1px solid ${color}44`,
  background: 'rgba(0,0,0,0.7)',
  backdropFilter: 'blur(4px)',
  fontFamily: 'var(--font-mono)',
  fontSize: '7px',
  fontWeight: 600,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color,
  whiteSpace: 'nowrap',
  boxShadow: `0 0 8px ${color}22`,
});

const statusBadgeStyle = (color: string): React.CSSProperties => ({
  ...badgeStyle(color),
  padding: '3px 8px',
  fontSize: '8px',
  border: `1px solid ${color}66`,
  boxShadow: `0 0 12px ${color}33`,
});

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export const SignalBadges: React.FC<SignalBadgesProps> = ({
  signals,
  status,
  disclosureLayer,
  offset = [0, 0.8, 0],
  showSignals,
  htmlPortal,
}) => {
  const badges = useMemo(() => {
    const allBadges: BadgeInfo[] = [];

    // Urgency badge (if significant)
    if (signals.urgency > 0.3) {
      allBadges.push({
        key: 'urgency',
        label: signals.urgency > 0.7 ? 'URGENT' : 'ATTENTION',
        value: signals.urgency,
        color: urgencyToColor(signals.urgency),
        priority: signals.urgency,
      });
    }

    // Drift badge (if significant)
    if (signals.drift > 0.2) {
      allBadges.push({
        key: 'drift',
        label: signals.drift > 0.6 ? 'DRIFTED' : 'DIVERGING',
        value: signals.drift,
        color: '#f2c96b',
        priority: signals.drift * 0.9,
      });
    }

    // Cost badge (if significant)
    if (signals.cost > 0.4) {
      allBadges.push({
        key: 'cost',
        label: `$${(signals.cost * 100).toFixed(0)}`,
        value: signals.cost,
        color: '#9aa4b4',
        priority: signals.cost * 0.5,
      });
    }

    // Risk badge (if high)
    if (signals.risk > 0.4) {
      allBadges.push({
        key: 'risk',
        label: 'RISK',
        value: signals.risk,
        color: STATUS_COLORS.failed,
        priority: signals.risk,
      });
    }

    // Effort badge (if significant)
    if (signals.effort > 0.5) {
      allBadges.push({
        key: 'effort',
        label: `${Math.round(signals.effort * 10)}h`,
        value: signals.effort,
        color: '#6b8cbe',
        priority: signals.effort * 0.4,
      });
    }

    // Filter by showSignals if provided
    const filtered = showSignals
      ? allBadges.filter((b) => showSignals.includes(b.key as keyof SignalMap))
      : allBadges;

    // Sort by priority and limit based on disclosure layer
    const sorted = filtered.sort((a, b) => b.priority - a.priority);

    if (disclosureLayer === 'L1') {
      return sorted.slice(0, 1); // L1: show top 1 signal chip
    } else if (disclosureLayer === 'L2' || disclosureLayer === 'L3') {
      return sorted.slice(0, 3); // L2/L3: show up to 3 badges
    }

    return []; // L0: no badges
  }, [signals, disclosureLayer, showSignals]);

  // Don't render at L0
  if (disclosureLayer === 'L0') {
    return null;
  }

  const statusColor = status ? STATUS_COLORS[status] : null;
  const showStatus = status && status !== 'ok';

  return (
    <Html
      portal={htmlPortal}
      position={offset}
      distanceFactor={12}
      zIndexRange={[100, 0]}
      style={{ pointerEvents: 'none' }}
    >
      <div style={containerStyle}>
        {/* Status badge (if not ok) */}
        {showStatus && statusColor && (
          <div style={statusBadgeStyle(statusColor)}>
            {status === 'running' ? 'RUNNING' : status === 'failed' ? 'FAILED' : 'STALE'}
          </div>
        )}

        {/* Signal badges */}
        {badges.length > 0 && (
          <div style={badgeRowStyle}>
            {badges.map((badge) => (
              <div key={badge.key} style={badgeStyle(badge.color)}>
                {badge.label}
              </div>
            ))}
          </div>
        )}
      </div>
    </Html>
  );
};

export default SignalBadges;
