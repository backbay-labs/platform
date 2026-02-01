'use client';

import { motion } from 'motion/react';
import React, { memo } from 'react';

import { useSentinelStore } from '@/state/sentinelStore';

/**
 * SentinelTether
 *
 * An SVG line connecting the Sentinel orb to its taskbar origin.
 * Visible during summoning phase, fades out during open phase.
 * Memoized to prevent unnecessary re-renders.
 */
export const SentinelTether: React.FC = memo(function SentinelTether() {
  const phase = useSentinelStore((s) => s.phase);
  const orbPosition = useSentinelStore((s) => s.orbPosition);
  const taskbarOrigin = useSentinelStore((s) => s.taskbarOrigin);

  // Only render during summoning or open phases
  if (phase === 'docked' || phase === 'dismissing' || phase === 'throwing' || phase === 'avatar') {
    return null;
  }

  // Determine opacity based on phase
  const targetOpacity = phase === 'summoning' ? 1 : 0;

  // Generate unique IDs to avoid conflicts if multiple instances
  const gradientId = 'sentinel-tether-gradient';
  const filterId = 'sentinel-tether-glow';

  return (
    <svg
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 9998,
      }}
    >
      <defs>
        {/* Linear gradient from golden to transparent */}
        <linearGradient
          id={gradientId}
          x1={taskbarOrigin.x}
          y1={taskbarOrigin.y}
          x2={orbPosition.x}
          y2={orbPosition.y}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#d4a84b" stopOpacity={0.8} />
          <stop offset="70%" stopColor="#d4a84b" stopOpacity={0.4} />
          <stop offset="100%" stopColor="#d4a84b" stopOpacity={0} />
        </linearGradient>

        {/* Glow filter */}
        <filter id={filterId} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <motion.line
        x1={taskbarOrigin.x}
        y1={taskbarOrigin.y}
        x2={orbPosition.x}
        y2={orbPosition.y}
        stroke={`url(#${gradientId})`}
        strokeWidth={2.5}
        strokeLinecap="round"
        filter={`url(#${filterId})`}
        initial={{ opacity: 1 }}
        animate={{ opacity: targetOpacity }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        style={{ willChange: 'opacity' }}
      />
    </svg>
  );
});
