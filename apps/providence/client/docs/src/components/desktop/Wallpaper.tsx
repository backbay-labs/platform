'use client';

import styled, { keyframes } from 'styled-components';

// Subtle inspection beam pulse
const inspectionPulse = keyframes`
  0%, 100% { opacity: 0.5; }
  50% { opacity: 0.7; }
`;

// Very slow drift for atmosphere
const atmosphericDrift = keyframes`
  0%, 100% { transform: translateX(0) translateY(0); }
  50% { transform: translateX(-8px) translateY(4px); }
`;

// Signal blink
const signalBlink = keyframes`
  0%, 90%, 100% { opacity: 0.8; }
  95% { opacity: 0.3; }
`;

const WallpaperContainer = styled.div`
  position: fixed;
  inset: 0;
  z-index: 0;
  height: 100vh;
  width: 100vw;
  pointer-events: none;
  background: var(--bg-void);
`;

// The PNG background image (prov-bg-3)
const BackgroundImage = styled.div`
  position: absolute;
  inset: 0;
  background-image: url('/prov-bg-3.png');
  background-size: cover;
  background-position: center center;
  background-repeat: no-repeat;
`;

// Warm inspection beam overlay (cold white but warmer, more human)
const InspectionBeam = styled.div`
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse 70% 50% at 70% 20%,
    rgba(240, 237, 232, 0.06) 0%,
    rgba(201, 160, 102, 0.03) 30%,
    transparent 60%
  );
  animation: ${inspectionPulse} 10s ease-in-out infinite;
`;

// Blueprint grid overlay (measurement ticks / rivet grid aesthetic)
const BlueprintGrid = styled.div`
  position: absolute;
  inset: 0;
  opacity: 0.025;
  background-image:
    linear-gradient(var(--accent-dim) 1px, transparent 1px),
    linear-gradient(90deg, var(--accent-dim) 1px, transparent 1px);
  background-size: 48px 48px;
`;

// Finer measurement tick marks
const MeasurementTicks = styled.div`
  position: absolute;
  inset: 0;
  opacity: 0.015;
  background-image:
    linear-gradient(var(--border-mid) 1px, transparent 1px),
    linear-gradient(90deg, var(--border-mid) 1px, transparent 1px);
  background-size: 12px 12px;
`;

// Subtle brass glow points (like inspection lamp reflections)
const BrassGlow = styled.div<{ $x: number; $y: number; $size: number }>`
  position: absolute;
  left: ${({ $x }) => $x}%;
  top: ${({ $y }) => $y}%;
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(201, 160, 102, 0.15) 0%,
    rgba(201, 160, 102, 0.05) 40%,
    transparent 70%
  );
  filter: blur(${({ $size }) => $size / 3}px);
  animation: ${atmosphericDrift} 25s ease-in-out infinite;
`;

// Signal red warning indicator (small, subtle)
const SignalLight = styled.div<{ $x: number; $y: number }>`
  position: absolute;
  left: ${({ $x }) => $x}%;
  top: ${({ $y }) => $y}%;
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--signal);
  box-shadow:
    0 0 4px var(--signal),
    0 0 12px var(--signal-glow);
  animation: ${signalBlink} 4s ease-in-out infinite;
`;

// Serial stamp / Arsenal mark (very subtle)
const ArsenalMark = styled.div<{ $x: number; $y: number; $rotation: number }>`
  position: absolute;
  left: ${({ $x }) => $x}%;
  top: ${({ $y }) => $y}%;
  font-family: var(--font-display);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.15em;
  color: var(--accent-dim);
  opacity: 0.04;
  transform: rotate(${({ $rotation }) => $rotation}deg);
  text-transform: uppercase;
  white-space: nowrap;
`;

// Five-point star marks (minimal)
const StarMark = styled.div<{ $x: number; $y: number }>`
  position: absolute;
  left: ${({ $x }) => $x}%;
  top: ${({ $y }) => $y}%;
  font-size: 10px;
  color: var(--accent);
  opacity: 0.06;

  &::before {
    content: '★';
  }
`;

// Vignette effect (darker, more industrial)
const VignetteLayer = styled.div`
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse at center,
    transparent 35%,
    rgba(8, 9, 11, 0.5) 100%
  );
`;

// Top edge brass accent line (like a document header)
const HeaderLine = styled.div`
  position: absolute;
  top: 0;
  left: 10%;
  right: 10%;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    var(--accent-dim) 20%,
    var(--accent) 50%,
    var(--accent-dim) 80%,
    transparent
  );
  opacity: 0.15;
`;

// Corner rivets (industrial detail)
const CornerRivet = styled.div<{ $position: 'tl' | 'tr' | 'bl' | 'br' }>`
  position: absolute;
  ${({ $position }) => {
    switch ($position) {
      case 'tl': return 'top: 20px; left: 20px;';
      case 'tr': return 'top: 20px; right: 20px;';
      case 'bl': return 'bottom: 70px; left: 20px;';
      case 'br': return 'bottom: 70px; right: 20px;';
    }
  }}
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--border-mid) 0%, var(--bg-raised) 100%);
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.06),
    0 1px 2px rgba(0, 0, 0, 0.3);
  opacity: 0.4;
`;

export function Wallpaper() {
  return (
    <WallpaperContainer>
      {/* Base image */}
      <BackgroundImage />

      {/* Inspection beam (warm white light) */}
      <InspectionBeam />

      {/* Blueprint / measurement grids */}
      <MeasurementTicks />
      <BlueprintGrid />

      {/* Brass glow accents */}
      <BrassGlow $x={72} $y={18} $size={120} />
      <BrassGlow $x={25} $y={65} $size={80} />
      <BrassGlow $x={85} $y={75} $size={60} />

      {/* Signal warning lights */}
      <SignalLight $x={92} $y={8} />
      <SignalLight $x={8} $y={88} />

      {/* Arsenal marks / serial stamps */}
      <ArsenalMark $x={5} $y={12} $rotation={-90}>MK-VII</ArsenalMark>
      <ArsenalMark $x={88} $y={85} $rotation={0}>PRV-2045</ArsenalMark>

      {/* Minimal star marks */}
      <StarMark $x={15} $y={8} />
      <StarMark $x={78} $y={92} />
      <StarMark $x={50} $y={5} />

      {/* Header accent line */}
      <HeaderLine />

      {/* Corner rivets */}
      <CornerRivet $position="tl" />
      <CornerRivet $position="tr" />
      <CornerRivet $position="bl" />
      <CornerRivet $position="br" />

      {/* Vignette */}
      <VignetteLayer />
    </WallpaperContainer>
  );
}
