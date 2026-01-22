'use client';

import styled, { keyframes } from 'styled-components';

const rotate = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

const pulse = keyframes`
  0%, 100% { opacity: 0.3; }
  50% { opacity: 0.6; }
`;

const drift = keyframes`
  0%, 100% { transform: translateX(0) translateY(0); }
  25% { transform: translateX(20px) translateY(-10px); }
  50% { transform: translateX(-10px) translateY(15px); }
  75% { transform: translateX(-15px) translateY(-5px); }
`;

const WallpaperContainer = styled.div`
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background: var(--bg-void);
  overflow: hidden;
`;

// Mystical fog layers
const FogLayer = styled.div<{ $depth: number }>`
  position: absolute;
  inset: 0;
  opacity: ${({ $depth }) => 0.03 + $depth * 0.02};
  animation: ${drift} ${({ $depth }) => 40 + $depth * 20}s ease-in-out infinite;
  animation-delay: ${({ $depth }) => $depth * -10}s;
  background: ${({ $depth }) =>
    $depth === 0
      ? 'radial-gradient(ellipse 120% 80% at 20% 30%, var(--ethereal-glow) 0%, transparent 60%)'
      : $depth === 1
      ? 'radial-gradient(ellipse 100% 60% at 80% 70%, var(--accent-glow) 0%, transparent 50%)'
      : 'radial-gradient(ellipse 80% 50% at 50% 50%, var(--prescient-glow) 0%, transparent 45%)'
  };
`;

// Ethereal glow points
const GlowPoint = styled.div<{ $x: number; $y: number; $color: string; $size: number }>`
  position: absolute;
  left: ${({ $x }) => $x}%;
  top: ${({ $y }) => $y}%;
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  border-radius: 50%;
  background: ${({ $color }) => $color};
  filter: blur(${({ $size }) => $size / 2}px);
  opacity: 0.15;
  animation: ${pulse} ${({ $size }) => 3 + $size / 30}s ease-in-out infinite;
`;

// Divination circle (outer ring)
const DivinationCircle = styled.div<{ $size: number; $x: number; $y: number }>`
  position: absolute;
  left: ${({ $x }) => $x}%;
  top: ${({ $y }) => $y}%;
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  border: 1px solid var(--border-subtle);
  opacity: 0.15;
  animation: ${rotate} 60s linear infinite;

  &::before {
    content: '';
    position: absolute;
    inset: 15%;
    border-radius: 50%;
    border: 1px dashed var(--border-subtle);
    opacity: 0.6;
    animation: ${rotate} 40s linear infinite reverse;
  }

  &::after {
    content: '';
    position: absolute;
    inset: 35%;
    border-radius: 50%;
    border: 1px solid var(--accent);
    opacity: 0.3;
    animation: ${rotate} 25s linear infinite;
  }
`;

// Runic marks
const RunicMark = styled.div<{ $x: number; $y: number; $rotation: number }>`
  position: absolute;
  left: ${({ $x }) => $x}%;
  top: ${({ $y }) => $y}%;
  font-family: var(--font-display);
  font-size: 24px;
  color: var(--ethereal);
  opacity: 0.08;
  transform: rotate(${({ $rotation }) => $rotation}deg);
  text-shadow: 0 0 20px var(--ethereal-glow);
`;

// Constellation lines
const ConstellationLine = styled.div<{ $x1: number; $y1: number; $x2: number; $y2: number }>`
  position: absolute;
  left: ${({ $x1 }) => $x1}%;
  top: ${({ $y1 }) => $y1}%;
  width: ${({ $x1, $y1, $x2, $y2 }) =>
    Math.sqrt(Math.pow(($x2 - $x1), 2) + Math.pow(($y2 - $y1), 2))}%;
  height: 1px;
  background: linear-gradient(
    90deg,
    var(--accent) 0%,
    transparent 100%
  );
  opacity: 0.05;
  transform-origin: left center;
  transform: rotate(${({ $x1, $y1, $x2, $y2 }) =>
    Math.atan2($y2 - $y1, $x2 - $x1) * (180 / Math.PI)}deg);
`;

// Grid pattern (subtle)
const GridLayer = styled.div`
  position: absolute;
  inset: 0;
  opacity: 0.015;
  background-image:
    linear-gradient(var(--border-subtle) 1px, transparent 1px),
    linear-gradient(90deg, var(--border-subtle) 1px, transparent 1px);
  background-size: 60px 60px;
`;

// Vignette effect
const VignetteLayer = styled.div`
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse at center,
    transparent 30%,
    rgba(2, 5, 5, 0.6) 100%
  );
`;

// Temporal shimmer
const ShimmerLayer = styled.div`
  position: absolute;
  inset: 0;
  background: linear-gradient(
    135deg,
    transparent 0%,
    rgba(0, 212, 170, 0.01) 25%,
    transparent 50%,
    rgba(159, 122, 234, 0.01) 75%,
    transparent 100%
  );
  animation: ${pulse} 8s ease-in-out infinite;
`;

export function Wallpaper() {
  return (
    <WallpaperContainer>
      {/* Fog layers */}
      <FogLayer $depth={0} />
      <FogLayer $depth={1} />
      <FogLayer $depth={2} />

      {/* Glow points */}
      <GlowPoint $x={15} $y={25} $color="var(--accent)" $size={80} />
      <GlowPoint $x={75} $y={65} $color="var(--ethereal)" $size={100} />
      <GlowPoint $x={45} $y={80} $color="var(--prescient)" $size={60} />
      <GlowPoint $x={85} $y={20} $color="var(--accent)" $size={50} />
      <GlowPoint $x={25} $y={70} $color="var(--ethereal)" $size={70} />

      {/* Divination circles */}
      <DivinationCircle $size={400} $x={20} $y={30} />
      <DivinationCircle $size={300} $x={80} $y={70} />
      <DivinationCircle $size={200} $x={60} $y={20} />

      {/* Runic marks */}
      <RunicMark $x={10} $y={50} $rotation={15}>◎</RunicMark>
      <RunicMark $x={90} $y={40} $rotation={-10}>◈</RunicMark>
      <RunicMark $x={30} $y={85} $rotation={5}>⬡</RunicMark>
      <RunicMark $x={70} $y={15} $rotation={-20}>⊛</RunicMark>
      <RunicMark $x={50} $y={60} $rotation={0}>⊙</RunicMark>

      {/* Constellation lines */}
      <ConstellationLine $x1={15} $y1={25} $x2={45} $y2={35} />
      <ConstellationLine $x1={45} $y1={35} $x2={70} $y2={20} />
      <ConstellationLine $x1={70} $y1={20} $x2={85} $y2={40} />
      <ConstellationLine $x1={20} $y1={60} $x2={35} $y2={75} />
      <ConstellationLine $x1={35} $y1={75} $x2={60} $y2={65} />

      {/* Grid */}
      <GridLayer />

      {/* Shimmer */}
      <ShimmerLayer />

      {/* Vignette */}
      <VignetteLayer />
    </WallpaperContainer>
  );
}
