'use client';

import { useState, useEffect } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { useDesktopOS } from '@backbay/bb-ui/desktop';
import { SentinelGlyph } from '@/components/icons/OpusGlyphs';

const pulse = keyframes`
  0%, 100% { opacity: 0.3; }
  50% { opacity: 0.7; }
`;

const glitchFlicker = keyframes`
  0% { opacity: 1; transform: translateX(0); }
  15% { opacity: 0.8; transform: translateX(-0.5px); }
  30% { opacity: 1; transform: translateX(0.5px); }
  45% { opacity: 0.7; transform: translateX(0); }
  60% { opacity: 1; transform: translateX(-0.3px); }
  75% { opacity: 0.9; transform: translateX(0); }
  100% { opacity: 1; transform: translateX(0); }
`;

const Container = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  pointer-events: auto;
`;

const OrbWrap = styled.button`
  position: relative;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  cursor: pointer;
  background: none;
  border: none;
  padding: 0;
  transition: transform 0.15s ease;

  &:hover {
    transform: scale(1.08);
  }

  &:focus {
    outline: none;
  }
`;

const Halo = styled.div`
  position: absolute;
  inset: -6px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(91, 164, 212, 0.25), transparent 65%);
  opacity: 0.6;
  animation: ${pulse} 3s ease-in-out infinite;
  pointer-events: none;
`;

const OrbInner = styled.div`
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: linear-gradient(160deg, rgba(10, 18, 32, 0.8), rgba(14, 23, 40, 0.95));
  border: 1px solid rgba(91, 164, 212, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--accent);
  box-shadow:
    0 2px 8px rgba(0, 0, 0, 0.3),
    inset 0 1px 0 rgba(91, 164, 212, 0.15);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;

  ${OrbWrap}:hover & {
    border-color: rgba(91, 164, 212, 0.6);
    box-shadow:
      0 2px 12px rgba(91, 164, 212, 0.2),
      inset 0 1px 0 rgba(91, 164, 212, 0.2);
  }
`;

const ActionButton = styled.button<{ $isGlitch?: boolean }>`
  padding: 5px 10px;
  border-radius: 4px;
  border: 1px solid rgba(91, 164, 212, 0.3);
  background: rgba(10, 18, 32, 0.6);
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: rgba(91, 164, 212, 0.85);
  transition: all 0.15s ease;
  min-width: 68px;
  text-align: center;

  &:hover {
    border-color: rgba(91, 164, 212, 0.6);
    background: rgba(91, 164, 212, 0.1);
    color: var(--accent);
  }

  ${({ $isGlitch }) =>
    $isGlitch &&
    css`
      animation: ${glitchFlicker} 0.12s steps(2) infinite;

      @media (prefers-reduced-motion: reduce) {
        animation: none;
      }
    `}
`;

/** Random integer in [min, max] inclusive */
function randomBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** Hook to manage glitch cycle timing */
function useGlitchCycle(): boolean {
  const [isGlitch, setIsGlitch] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);

    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion) return;

    let timeoutId: ReturnType<typeof setTimeout>;

    const scheduleNextGlitch = () => {
      const interval = randomBetween(15000, 25000);
      timeoutId = setTimeout(() => {
        setIsGlitch(true);

        const duration = randomBetween(400, 700);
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

export function OpusSentinel() {
  const { processes } = useDesktopOS();
  const isGlitch = useGlitchCycle();

  const handleOrbClick = () => {
    // Open the Sentinel app
    processes.launch('sentinel');
  };

  const handleProtocolsClick = () => {
    processes.launch('protocols');
  };

  const handleConduitClick = () => {
    processes.launch('conduit');
  };

  // Labels: base vs glitch state
  const leftLabel = isGlitch ? '< STATUS >' : 'PROTOCOLS';
  const rightLabel = isGlitch ? '< SYNC >' : 'CONDUIT';

  return (
    <Container>
      <ActionButton type="button" onClick={handleProtocolsClick} $isGlitch={isGlitch}>
        {leftLabel}
      </ActionButton>
      <OrbWrap onClick={handleOrbClick} title="Sentinel Monitor">
        <Halo />
        <OrbInner>
          <SentinelGlyph size={18} />
        </OrbInner>
      </OrbWrap>
      <ActionButton type="button" onClick={handleConduitClick} $isGlitch={isGlitch}>
        {rightLabel}
      </ActionButton>
    </Container>
  );
}
