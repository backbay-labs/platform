'use client';

import styled, { keyframes } from 'styled-components';

const radarSweep = keyframes`
  0% {
    transform: rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
  }
`;

const scanLine = keyframes`
  0% {
    top: -5%;
  }
  100% {
    top: 105%;
  }
`;

const pulseGlow = keyframes`
  0%, 100% {
    opacity: 0.3;
  }
  50% {
    opacity: 0.5;
  }
`;

const WallpaperContainer = styled.div`
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background: var(--bg-void);
  overflow: hidden;
`;

// Deep blue ambient glow
const AmbientLayer = styled.div`
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse 100% 60% at 50% 0%, rgba(74, 123, 247, 0.06) 0%, transparent 50%),
    radial-gradient(ellipse 80% 50% at 20% 100%, rgba(74, 123, 247, 0.04) 0%, transparent 40%),
    radial-gradient(ellipse 60% 40% at 90% 80%, rgba(74, 123, 247, 0.03) 0%, transparent 40%);
`;

// Tactical grid overlay
const GridLayer = styled.div`
  position: absolute;
  inset: 0;
  opacity: 0.08;
  background-image:
    linear-gradient(var(--accent) 1px, transparent 1px),
    linear-gradient(90deg, var(--accent) 1px, transparent 1px);
  background-size: 60px 60px;
`;

// Finer sub-grid
const SubGridLayer = styled.div`
  position: absolute;
  inset: 0;
  opacity: 0.03;
  background-image:
    linear-gradient(var(--accent) 1px, transparent 1px),
    linear-gradient(90deg, var(--accent) 1px, transparent 1px);
  background-size: 15px 15px;
`;

// Corner brackets - top left
const CornerBracket = styled.div<{ $position: 'tl' | 'tr' | 'bl' | 'br' }>`
  position: absolute;
  width: 80px;
  height: 80px;
  opacity: 0.4;

  ${({ $position }) => {
    switch ($position) {
      case 'tl':
        return `
          top: 20px;
          left: 20px;
          border-top: 2px solid var(--accent);
          border-left: 2px solid var(--accent);
        `;
      case 'tr':
        return `
          top: 20px;
          right: 20px;
          border-top: 2px solid var(--accent);
          border-right: 2px solid var(--accent);
        `;
      case 'bl':
        return `
          bottom: 72px;
          left: 20px;
          border-bottom: 2px solid var(--accent);
          border-left: 2px solid var(--accent);
        `;
      case 'br':
        return `
          bottom: 72px;
          right: 20px;
          border-bottom: 2px solid var(--accent);
          border-right: 2px solid var(--accent);
        `;
    }
  }}
`;

// Radar sweep effect in corner
const RadarContainer = styled.div`
  position: absolute;
  bottom: 100px;
  right: 40px;
  width: 200px;
  height: 200px;
  opacity: 0.15;
`;

const RadarCircle = styled.div<{ $size: number }>`
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  border: 1px solid var(--accent);
  border-radius: 50%;
`;

const RadarSweepLine = styled.div`
  position: absolute;
  top: 50%;
  left: 50%;
  width: 50%;
  height: 2px;
  background: linear-gradient(90deg, var(--accent), transparent);
  transform-origin: left center;
  animation: ${radarSweep} 4s linear infinite;
`;

const RadarCenter = styled.div`
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 4px;
  height: 4px;
  background: var(--accent);
  box-shadow: 0 0 10px var(--accent);
`;

// Horizontal scan line
const ScanLineLayer = styled.div`
  position: absolute;
  inset: 0;
  overflow: hidden;
`;

const ScanLine = styled.div`
  position: absolute;
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(
    90deg,
    transparent 0%,
    var(--accent) 20%,
    var(--accent) 80%,
    transparent 100%
  );
  opacity: 0.1;
  animation: ${scanLine} 8s linear infinite;
`;

// Shield emblem watermark
const ShieldWatermark = styled.div`
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  font-size: 400px;
  color: var(--accent);
  opacity: 0.015;
  font-family: var(--font-display);
  pointer-events: none;
  user-select: none;
`;

// Pulsing center glow
const CenterGlow = styled.div`
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 600px;
  height: 600px;
  background: radial-gradient(
    ellipse at center,
    rgba(74, 123, 247, 0.08) 0%,
    transparent 50%
  );
  animation: ${pulseGlow} 4s ease-in-out infinite;
`;

// Vignette effect
const VignetteLayer = styled.div`
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at center, transparent 30%, rgba(2, 3, 6, 0.6) 100%);
`;

// Status indicators along edges
const EdgeIndicators = styled.div`
  position: absolute;
  top: 40px;
  left: 40px;
  display: flex;
  gap: 8px;
  opacity: 0.3;
`;

const StatusDot = styled.div<{ $active?: boolean }>`
  width: 6px;
  height: 6px;
  background: ${({ $active }) => ($active ? 'var(--secure)' : 'var(--border-mid)')};
  box-shadow: ${({ $active }) => ($active ? '0 0 8px var(--secure-glow)' : 'none')};
`;

// Coordinate readout
const CoordinateReadout = styled.div`
  position: absolute;
  top: 40px;
  right: 40px;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--accent);
  opacity: 0.2;
  letter-spacing: 0.1em;
`;

export function Wallpaper() {
  return (
    <WallpaperContainer>
      <AmbientLayer />
      <SubGridLayer />
      <GridLayer />

      <CornerBracket $position="tl" />
      <CornerBracket $position="tr" />
      <CornerBracket $position="bl" />
      <CornerBracket $position="br" />

      <CenterGlow />
      <ShieldWatermark>◆</ShieldWatermark>

      <ScanLineLayer>
        <ScanLine />
      </ScanLineLayer>

      <RadarContainer>
        <RadarCircle $size={200} />
        <RadarCircle $size={150} />
        <RadarCircle $size={100} />
        <RadarCircle $size={50} />
        <RadarSweepLine />
        <RadarCenter />
      </RadarContainer>

      <EdgeIndicators>
        <StatusDot $active />
        <StatusDot $active />
        <StatusDot />
        <StatusDot $active />
      </EdgeIndicators>

      <CoordinateReadout>
        SYS_AEGIS_01<br />
        SECTOR: ALPHA<br />
        STATUS: NOMINAL
      </CoordinateReadout>

      <VignetteLayer />
    </WallpaperContainer>
  );
}
