'use client';

/**
 * SentinelOverlay
 *
 * The main overlay container for the Sentinel orb and menu system.
 * Handles backdrop, escape key dismissal, and rendering sub-components.
 */

import { AnimatePresence, motion } from 'motion/react';
import React, { useEffect, useCallback, useRef, useState } from 'react';
import styled from 'styled-components';

import { useSentinelStore } from './sentinelStore';
import { AvatarMode } from './AvatarMode';
import { CardinalMenu } from './CardinalMenu';
import { SentinelOrb } from './SentinelOrb';
import { SentinelTether } from './SentinelTether';

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const Backdrop = styled(motion.div)`
  position: fixed;
  inset: 0;
  z-index: 9500;
  background: rgba(0, 0, 0, 0.3);
  pointer-events: auto;
`;

const OverlayContainer = styled(motion.div)`
  position: fixed;
  inset: 0;
  z-index: 9500;
  pointer-events: none;

  & > * {
    pointer-events: auto;
  }
`;

const DebugLayer = styled.div`
  position: fixed;
  inset: 0;
  z-index: 10050;
  pointer-events: none;
  font-family: var(--font-mono);
`;

const DebugCross = styled.div<{ $color: string }>`
  position: fixed;
  width: 12px;
  height: 12px;
  border: 1px solid ${({ $color }) => $color};
  border-radius: 2px;
  transform: translate(-50%, -50%);
  box-shadow: 0 0 8px ${({ $color }) => $color};

  &::before,
  &::after {
    content: '';
    position: absolute;
    background: ${({ $color }) => $color};
  }

  &::before {
    width: 1px;
    height: 28px;
    left: 50%;
    top: -8px;
    transform: translateX(-50%);
  }

  &::after {
    height: 1px;
    width: 28px;
    top: 50%;
    left: -8px;
    transform: translateY(-50%);
  }
`;

const DebugLabel = styled.div<{ $color: string }>`
  position: fixed;
  transform: translate(10px, -14px);
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ $color }) => $color};
  text-shadow: 0 0 8px rgba(0, 0, 0, 0.6);
`;

const DEBUG_ENABLED = process.env.NODE_ENV !== 'production';

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export const SentinelOverlay: React.FC = () => {
  const phase = useSentinelStore((s) => s.phase);
  const dismiss = useSentinelStore((s) => s.dismiss);
  const orbPosition = useSentinelStore((s) => s.orbPosition);
  const targetPosition = useSentinelStore((s) => s.targetPosition);
  const taskbarOrigin = useSentinelStore((s) => s.taskbarOrigin);
  const [orbDomCenter, setOrbDomCenter] = useState<{ x: number; y: number } | null>(null);
  const lastDomCenterRef = useRef<{ x: number; y: number } | null>(null);
  const rafRef = useRef<number | null>(null);

  const isVisible = phase !== 'docked';
  const isAvatarMode = phase === 'avatar';
  const canDismiss = phase === 'open' || phase === 'avatar';

  // Handle escape key to dismiss
  const handleEscapeKey = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape' && canDismiss) {
        dismiss();
      }
    },
    [canDismiss, dismiss]
  );

  useEffect(() => {
    if (isVisible && typeof window !== 'undefined') {
      window.addEventListener('keydown', handleEscapeKey);
      return () => window.removeEventListener('keydown', handleEscapeKey);
    }
  }, [isVisible, handleEscapeKey]);

  useEffect(() => {
    if (!DEBUG_ENABLED || phase === 'docked') {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    const tick = () => {
      const el = document.querySelector('[data-sentinel-orb="true"]') as HTMLElement | null;
      if (el) {
        const rect = el.getBoundingClientRect();
        const next = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        const prev = lastDomCenterRef.current;
        if (!prev || Math.abs(prev.x - next.x) > 0.25 || Math.abs(prev.y - next.y) > 0.25) {
          lastDomCenterRef.current = next;
          setOrbDomCenter(next);
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [phase]);

  // Handle click outside (on backdrop) to dismiss
  const handleBackdropClick = useCallback(() => {
    if (canDismiss) {
      dismiss();
    }
  }, [canDismiss, dismiss]);

  return (
    <AnimatePresence>
      {isVisible && (
        <>
          <Backdrop
            key="sentinel-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            onClick={handleBackdropClick}
          />
          <OverlayContainer
            key="sentinel-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            {isAvatarMode ? (
              <AvatarMode />
            ) : (
              <>
                <SentinelTether />
                <SentinelOrb />
                <CardinalMenu />
              </>
            )}
          </OverlayContainer>
          {DEBUG_ENABLED && (
            <DebugLayer>
              <DebugCross
                $color="#00ffd5"
                style={{ left: orbPosition.x, top: orbPosition.y }}
              />
              <DebugLabel
                $color="#00ffd5"
                style={{ left: orbPosition.x, top: orbPosition.y }}
              >
                store ({orbPosition.x.toFixed(1)}, {orbPosition.y.toFixed(1)})
              </DebugLabel>
              {orbDomCenter && (
                <>
                  <DebugCross
                    $color="#f2c96b"
                    style={{ left: orbDomCenter.x, top: orbDomCenter.y }}
                  />
                  <DebugLabel
                    $color="#f2c96b"
                    style={{ left: orbDomCenter.x, top: orbDomCenter.y }}
                  >
                    dom ({orbDomCenter.x.toFixed(1)}, {orbDomCenter.y.toFixed(1)})
                  </DebugLabel>
                </>
              )}
              <DebugCross
                $color="#ff4d4f"
                style={{ left: targetPosition.x, top: targetPosition.y }}
              />
              <DebugLabel
                $color="#ff4d4f"
                style={{ left: targetPosition.x, top: targetPosition.y }}
              >
                target ({targetPosition.x.toFixed(1)}, {targetPosition.y.toFixed(1)})
              </DebugLabel>
              <DebugCross
                $color="#8aa4c4"
                style={{ left: taskbarOrigin.x, top: taskbarOrigin.y }}
              />
              <DebugLabel
                $color="#8aa4c4"
                style={{ left: taskbarOrigin.x, top: taskbarOrigin.y }}
              >
                dock ({taskbarOrigin.x.toFixed(1)}, {taskbarOrigin.y.toFixed(1)})
              </DebugLabel>
            </DebugLayer>
          )}
        </>
      )}
    </AnimatePresence>
  );
};

export default SentinelOverlay;
