'use client';

import { Canvas } from '@react-three/fiber';
import { AnimatePresence, motion } from 'motion/react';
import { Suspense, useRef, useCallback, useState, useEffect, memo } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { GlyphObject } from '@/components/three/glyph/GlyphObject';
import { useProcessStore } from '@/state/processStore';
import { useSentinelStore } from '@backbay/bb-ui';

const pulse = keyframes`
  0%, 100% { opacity: 0.4; }
  50% { opacity: 0.8; }
`;

const glitchFlicker = keyframes`
  0% { opacity: 1; transform: translateX(0); }
  10% { opacity: 0.7; transform: translateX(-1px); }
  20% { opacity: 1; transform: translateX(1px); }
  30% { opacity: 0.8; transform: translateX(0); text-shadow: -1px 0 rgba(212, 168, 75, 0.5), 1px 0 rgba(107, 140, 190, 0.4); }
  40% { opacity: 1; transform: translateX(-0.5px); }
  50% { opacity: 0.6; transform: translateX(0); }
  60% { opacity: 1; transform: translateX(0.5px); text-shadow: 1px 0 rgba(212, 168, 75, 0.4), -1px 0 rgba(107, 140, 190, 0.3); }
  70% { opacity: 0.9; transform: translateX(0); }
  80% { opacity: 1; transform: translateX(-0.5px); }
  90% { opacity: 0.85; transform: translateX(0); }
  100% { opacity: 1; transform: translateX(0); text-shadow: none; }
`;

const Container = styled(motion.div)`
  display: flex;
  align-items: center;
  gap: 6px;
  pointer-events: auto;
  will-change: opacity;
`;

const OrbWrap = styled.button`
  position: relative;
  width: 38px;
  height: 38px;
  flex-shrink: 0;
  cursor: pointer;
  background: none;
  border: none;
  padding: 0;

  &:focus {
    outline: none;
  }
`;

const Halo = styled.div`
  position: absolute;
  inset: -8px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(212, 168, 75, 0.3), transparent 65%);
  opacity: 0.7;
  animation: ${pulse} 4s ease-in-out infinite;
  pointer-events: none;
`;

const CanvasWrap = styled.div`
  width: 38px;
  height: 38px;
  border-radius: 50%;
  overflow: hidden;
  background: linear-gradient(160deg, rgba(0, 0, 0, 0.6), rgba(8, 8, 10, 0.85));
  border: 1px solid rgba(212, 168, 75, 0.3);
`;

const ActionButton = styled.button<{ $isGlitch?: boolean }>`
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid rgba(212, 168, 75, 0.3);
  background: rgba(0, 0, 0, 0.5);
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: rgba(212, 168, 75, 0.9);
  transition: all 0.2s ease;
  min-width: 72px;
  text-align: center;

  &:hover {
    border-color: rgba(212, 168, 75, 0.7);
    background: rgba(212, 168, 75, 0.12);
  }

  ${({ $isGlitch }) =>
    $isGlitch &&
    css`
      animation: ${glitchFlicker} 0.15s steps(2) infinite;
      
      @media (prefers-reduced-motion: reduce) {
        animation: none;
      }
    `}
`;

/** Random integer in [min, max] inclusive */
function randomBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** Memoized orb canvas to prevent Three.js re-initialization */
const OrbCanvas = memo(function OrbCanvas() {
  return (
    <Canvas dpr={[1, 1.5]} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={0.5} />
      <pointLight position={[3, 2, 4]} intensity={0.8} color="#d4a84b" />
      <pointLight position={[-3, -2, -4]} intensity={0.5} color="#6b8cbe" />
      <Suspense fallback={null}>
        <GlyphObject state="idle" variant="sentinel" scale={0.85} />
      </Suspense>
    </Canvas>
  );
});

/** Hook to manage glitch cycle timing */
function useGlitchCycle(): boolean {
  const [isGlitch, setIsGlitch] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Check reduced motion preference
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);

    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Glitch cycle loop
  useEffect(() => {
    if (prefersReducedMotion) return;

    let timeoutId: ReturnType<typeof setTimeout>;

    const scheduleNextGlitch = () => {
      const interval = randomBetween(12000, 18000);
      timeoutId = setTimeout(() => {
        setIsGlitch(true);

        const duration = randomBetween(500, 900);
        setTimeout(() => {
          setIsGlitch(false);
          scheduleNextGlitch();
        }, duration);
      }, interval);
    };

    scheduleNextGlitch();

    return () => clearTimeout(timeoutId);
  }, [prefersReducedMotion]);

  return prefersReducedMotion ? false : isGlitch;
}

export function AngelSentinel() {
  const openProcess = useProcessStore((state) => state.open);
  const orbRef = useRef<HTMLButtonElement>(null);
  const isGlitch = useGlitchCycle();

  const phase = useSentinelStore((s) => s.phase);
  const summon = useSentinelStore((s) => s.summon);
  const setTaskbarOrigin = useSentinelStore((s) => s.setTaskbarOrigin);
  const setOrbPosition = useSentinelStore((s) => s.setOrbPosition);

  const handleOrbClick = useCallback(() => {
    if (!orbRef.current) return;

    // Get the orb's center position
    const rect = orbRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    // Set the taskbar origin for tether and return animation
    setTaskbarOrigin({ x: centerX, y: centerY });
    setOrbPosition({ x: centerX, y: centerY });

    // Trigger summon
    summon();
  }, [summon, setTaskbarOrigin, setOrbPosition]);

  // Hide when sentinel is summoned (orb is shown in overlay)
  const isVisible = phase === 'docked';

  // Labels: base vs glitch state
  const leftLabel = isGlitch ? '< THRONE >' : 'ELLEVATE';
  const rightLabel = isGlitch ? '< ERA >' : 'WITNESS';

  return (
    <AnimatePresence mode="wait">
      {isVisible && (
        <Container
          key="angel-sentinel"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
        >
          <ActionButton type="button" onClick={() => openProcess('console')} $isGlitch={isGlitch}>
            {leftLabel}
          </ActionButton>
          <OrbWrap ref={orbRef} onClick={handleOrbClick}>
            <Halo />
            <CanvasWrap>
              <OrbCanvas />
            </CanvasWrap>
          </OrbWrap>
          <ActionButton type="button" onClick={() => openProcess('graphlens')} $isGlitch={isGlitch}>
            {rightLabel}
          </ActionButton>
        </Container>
      )}
    </AnimatePresence>
  );
}
