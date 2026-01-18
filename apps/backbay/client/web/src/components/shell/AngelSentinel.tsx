'use client';

import { Canvas } from '@react-three/fiber';
import { Suspense } from 'react';
import styled, { keyframes } from 'styled-components';
import { GlyphObject } from '@/components/three/glyph/GlyphObject';
import { useProcessStore } from '@/state/processStore';

const pulse = keyframes`
  0%, 100% { opacity: 0.35; }
  50% { opacity: 0.7; }
`;

const Float = keyframes`
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-6px); }
`;

const Container = styled.div`
  position: fixed;
  right: 22px;
  bottom: 72px;
  z-index: 120;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  pointer-events: auto;
`;

const Reliquary = styled.div`
  width: 140px;
  height: 160px;
  padding: 10px;
  border-radius: 16px;
  border: 1px solid rgba(212, 168, 75, 0.3);
  background: linear-gradient(160deg, rgba(0, 0, 0, 0.75), rgba(8, 8, 10, 0.95));
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(14px);
  animation: ${Float} 6s ease-in-out infinite;
  position: relative;
`;

const Halo = styled.div`
  position: absolute;
  inset: -20%;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(212, 168, 75, 0.18), transparent 60%);
  opacity: 0.5;
  animation: ${pulse} 4s ease-in-out infinite;
  pointer-events: none;
`;

const Title = styled.div`
  text-align: center;
  font-family: var(--font-display);
  font-size: 11px;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: rgba(212, 168, 75, 0.85);
`;

const SubTitle = styled.div`
  text-align: center;
  margin-top: 4px;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: rgba(148, 163, 184, 0.8);
`;

const ActionRow = styled.div`
  display: flex;
  gap: 8px;
`;

const ActionButton = styled.button`
  padding: 6px 10px;
  border-radius: 10px;
  border: 1px solid rgba(212, 168, 75, 0.3);
  background: rgba(0, 0, 0, 0.6);
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgba(212, 168, 75, 0.9);
  transition: all 0.2s ease;

  &:hover {
    border-color: rgba(212, 168, 75, 0.7);
    background: rgba(212, 168, 75, 0.12);
  }
`;

const CanvasWrap = styled.div`
  width: 100%;
  height: 100px;
  border-radius: 12px;
  overflow: hidden;
`;

export function AngelSentinel() {
  const openProcess = useProcessStore((state) => state.open);

  return (
    <Container data-shell-target="window">
      <Reliquary>
        <Halo />
        <CanvasWrap>
          <Canvas dpr={[1, 1.5]} gl={{ antialias: true, alpha: true }}>
            <ambientLight intensity={0.5} />
            <pointLight position={[3, 2, 4]} intensity={0.7} color="#d4a84b" />
            <pointLight position={[-3, -2, -4]} intensity={0.4} color="#6b8cbe" />
            <Suspense fallback={null}>
              <GlyphObject state="idle" variant="sentinel" scale={0.9} />
            </Suspense>
          </Canvas>
        </CanvasWrap>
        <Title>Sentinel</Title>
        <SubTitle>Angel Node</SubTitle>
      </Reliquary>
      <ActionRow>
        <ActionButton type="button" onClick={() => openProcess('cathedral')}>Console</ActionButton>
        <ActionButton type="button" onClick={() => openProcess('graphlens')}>Lens</ActionButton>
      </ActionRow>
    </Container>
  );
}
