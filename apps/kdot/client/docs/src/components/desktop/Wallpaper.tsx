'use client';

import styled, { keyframes } from 'styled-components';

const matrixFall = keyframes`
  0% { transform: translateY(-100%); opacity: 0; }
  10% { opacity: 1; }
  90% { opacity: 1; }
  100% { transform: translateY(100vh); opacity: 0; }
`;

const pulseGlow = keyframes`
  0%, 100% { opacity: 0.02; }
  50% { opacity: 0.05; }
`;

const scanLine = keyframes`
  0% { transform: translateY(-100%); }
  100% { transform: translateY(100vh); }
`;

const WallpaperContainer = styled.div`
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background: var(--bg-void);
  overflow: hidden;
`;

// Core circuit grid pattern
const CircuitLayer = styled.div`
  position: absolute;
  inset: 0;
  opacity: 0.025;
  background-image:
    linear-gradient(var(--accent) 1px, transparent 1px),
    linear-gradient(90deg, var(--accent) 1px, transparent 1px);
  background-size: 48px 48px;
`;

// Smaller grid overlay
const MicroGridLayer = styled.div`
  position: absolute;
  inset: 0;
  opacity: 0.015;
  background-image:
    linear-gradient(var(--accent) 1px, transparent 1px),
    linear-gradient(90deg, var(--accent) 1px, transparent 1px);
  background-size: 12px 12px;
`;

// Connection nodes at intersections
const NodeLayer = styled.div`
  position: absolute;
  inset: 0;
  opacity: 0.04;
  background-image: radial-gradient(circle at center, var(--accent) 2px, transparent 2px);
  background-size: 48px 48px;
`;

// Matrix-style falling characters (CSS only)
const MatrixColumn = styled.div<{ $delay: number; $left: number; $duration: number }>`
  position: absolute;
  top: 0;
  left: ${({ $left }) => $left}%;
  width: 12px;
  height: 200%;
  opacity: 0;
  animation: ${matrixFall} ${({ $duration }) => $duration}s linear infinite;
  animation-delay: ${({ $delay }) => $delay}s;
  background: linear-gradient(
    180deg,
    transparent 0%,
    var(--accent) 20%,
    var(--matrix) 50%,
    var(--accent) 80%,
    transparent 100%
  );
  mask-image: linear-gradient(
    180deg,
    transparent 0%,
    black 10%,
    black 90%,
    transparent 100%
  );
  filter: blur(0.5px);
`;

// Ambient glow from corners
const AmbientLayer = styled.div`
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse 60% 40% at 0% 0%, rgba(0, 212, 170, 0.08) 0%, transparent 50%),
    radial-gradient(ellipse 50% 30% at 100% 0%, rgba(0, 212, 170, 0.05) 0%, transparent 40%),
    radial-gradient(ellipse 40% 40% at 100% 100%, rgba(0, 255, 136, 0.04) 0%, transparent 40%),
    radial-gradient(ellipse 60% 30% at 0% 100%, rgba(0, 180, 216, 0.03) 0%, transparent 40%);
  animation: ${pulseGlow} 8s ease-in-out infinite;
`;

// Central kernel glow
const KernelGlow = styled.div`
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 600px;
  height: 600px;
  background: radial-gradient(
    circle at center,
    rgba(0, 212, 170, 0.06) 0%,
    rgba(0, 212, 170, 0.02) 30%,
    transparent 70%
  );
  animation: ${pulseGlow} 4s ease-in-out infinite;
`;

// Horizontal scan line effect
const ScanLayer = styled.div`
  position: absolute;
  inset: 0;
  overflow: hidden;
  opacity: 0.03;

  &::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    height: 2px;
    background: linear-gradient(90deg, transparent, var(--accent), transparent);
    animation: ${scanLine} 8s linear infinite;
  }
`;

// Vignette effect
const VignetteLayer = styled.div`
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse at center,
    transparent 30%,
    rgba(1, 4, 3, 0.4) 70%,
    rgba(1, 4, 3, 0.8) 100%
  );
`;

// Data stream accent on edges
const DataStreamLeft = styled.div`
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 2px;
  background: linear-gradient(
    180deg,
    transparent 0%,
    var(--accent) 20%,
    var(--accent) 80%,
    transparent 100%
  );
  opacity: 0.15;
  box-shadow: 0 0 20px var(--accent-glow);
`;

const DataStreamRight = styled.div`
  position: absolute;
  right: 0;
  top: 0;
  bottom: 0;
  width: 1px;
  background: linear-gradient(
    180deg,
    transparent 0%,
    var(--accent-dim) 30%,
    var(--accent-dim) 70%,
    transparent 100%
  );
  opacity: 0.1;
`;

// Terminal prompt watermark
const Watermark = styled.div`
  position: absolute;
  bottom: 80px;
  right: 40px;
  font-family: var(--font-mono);
  font-size: 120px;
  font-weight: 700;
  color: var(--accent);
  opacity: 0.015;
  user-select: none;
  line-height: 1;
`;

// Generate matrix columns
const generateMatrixColumns = () => {
  const columns = [];
  for (let i = 0; i < 20; i++) {
    columns.push({
      id: i,
      left: Math.random() * 100,
      delay: Math.random() * 10,
      duration: 15 + Math.random() * 10,
    });
  }
  return columns;
};

const matrixColumns = generateMatrixColumns();

export function Wallpaper() {
  return (
    <WallpaperContainer>
      <CircuitLayer />
      <MicroGridLayer />
      <NodeLayer />
      <AmbientLayer />
      <KernelGlow />

      {/* Matrix rain effect */}
      {matrixColumns.map((col) => (
        <MatrixColumn
          key={col.id}
          $left={col.left}
          $delay={col.delay}
          $duration={col.duration}
        />
      ))}

      <ScanLayer />
      <DataStreamLeft />
      <DataStreamRight />
      <VignetteLayer />
      <Watermark>{'>'}</Watermark>
    </WallpaperContainer>
  );
}
