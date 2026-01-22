'use client';

import styled, { keyframes } from 'styled-components';

const WallpaperContainer = styled.div`
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background: var(--bg-void);
`;

// Subtle gradient layer with platinum silver tones
const AmbientLayer = styled.div`
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse 80% 50% at 50% 0%, rgba(232, 232, 232, 0.03) 0%, transparent 50%),
    radial-gradient(ellipse 60% 40% at 80% 30%, rgba(232, 232, 232, 0.02) 0%, transparent 40%),
    radial-gradient(ellipse 50% 50% at 20% 70%, rgba(200, 200, 200, 0.015) 0%, transparent 40%);
`;

// Minimal grid pattern - very subtle
const GridLayer = styled.div`
  position: absolute;
  inset: 0;
  opacity: 0.015;
  background-image:
    linear-gradient(var(--border-subtle) 1px, transparent 1px),
    linear-gradient(90deg, var(--border-subtle) 1px, transparent 1px);
  background-size: 80px 80px;
`;

// Origin point - central focal element
const pulseAnimation = keyframes`
  0%, 100% { opacity: 0.3; transform: translate(-50%, -50%) scale(1); }
  50% { opacity: 0.5; transform: translate(-50%, -50%) scale(1.1); }
`;

const OriginPoint = styled.div`
  position: absolute;
  top: 50%;
  left: 50%;
  width: 200px;
  height: 200px;
  transform: translate(-50%, -50%);
  background: radial-gradient(circle, rgba(232, 232, 232, 0.04) 0%, transparent 70%);
  border-radius: 50%;
  animation: ${pulseAnimation} 8s ease-in-out infinite;
`;

// Concentric rings emanating from origin
const RingsLayer = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
`;

const Ring = styled.div<{ $size: number; $delay: number }>`
  position: absolute;
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  border: 1px solid rgba(232, 232, 232, 0.03);
  border-radius: 50%;
  opacity: ${({ $delay }) => 0.5 - ($delay * 0.1)};
`;

// Minimal noise texture
const TextureLayer = styled.div`
  position: absolute;
  inset: 0;
  opacity: 0.015;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E");
`;

// Vignette - very subtle
const VignetteLayer = styled.div`
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at center, transparent 50%, rgba(0, 0, 0, 0.3) 100%);
`;

// Vertical lines - minimal accent
const VerticalLines = styled.div`
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 400px;
  opacity: 0.02;
  background: repeating-linear-gradient(
    90deg,
    transparent 0px,
    transparent 79px,
    var(--accent) 79px,
    var(--accent) 80px
  );
`;

export function Wallpaper() {
  return (
    <WallpaperContainer>
      <AmbientLayer />
      <GridLayer />
      <RingsLayer>
        <Ring $size={300} $delay={0} />
        <Ring $size={500} $delay={1} />
        <Ring $size={700} $delay={2} />
        <Ring $size={900} $delay={3} />
      </RingsLayer>
      <OriginPoint />
      <VerticalLines />
      <TextureLayer />
      <VignetteLayer />
    </WallpaperContainer>
  );
}
