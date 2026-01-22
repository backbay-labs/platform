'use client';

import styled, { keyframes } from 'styled-components';

const WallpaperContainer = styled.div`
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background: var(--bg-void);
`;

// Warm ambient glow - creative studio lighting
const AmbientLayer = styled.div`
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse 90% 50% at 30% 10%, rgba(212, 175, 55, 0.08) 0%, transparent 50%),
    radial-gradient(ellipse 70% 40% at 80% 30%, rgba(199, 125, 142, 0.05) 0%, transparent 40%),
    radial-gradient(ellipse 60% 50% at 20% 90%, rgba(194, 160, 96, 0.04) 0%, transparent 40%),
    radial-gradient(ellipse 50% 30% at 90% 80%, rgba(212, 175, 55, 0.03) 0%, transparent 35%);
`;

// Subtle canvas texture
const CanvasLayer = styled.div`
  position: absolute;
  inset: 0;
  opacity: 0.02;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E");
`;

// Easel frame pattern on left edge - studio feel
const EaselLayer = styled.div`
  position: absolute;
  left: 0;
  top: 50px;
  bottom: 50px;
  width: 4px;
  background: linear-gradient(
    180deg,
    transparent,
    var(--accent) 20%,
    var(--rose) 50%,
    var(--ochre) 80%,
    transparent
  );
  opacity: 0.15;
`;

// Gallery hanging wire pattern
const GalleryWireLayer = styled.div`
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 100px;
  opacity: 0.04;
  background: repeating-linear-gradient(
    90deg,
    transparent 0px,
    transparent 120px,
    var(--accent) 120px,
    var(--accent) 121px,
    transparent 121px,
    transparent 240px
  );
  mask-image: linear-gradient(180deg, rgba(0, 0, 0, 0.3) 0%, transparent 100%);
`;

// Floating paint splatter accents
const driftAnimation = keyframes`
  0%, 100% {
    transform: translate(0, 0) rotate(0deg);
    opacity: 0.06;
  }
  25% {
    transform: translate(5px, -8px) rotate(2deg);
    opacity: 0.08;
  }
  50% {
    transform: translate(-3px, -12px) rotate(-1deg);
    opacity: 0.05;
  }
  75% {
    transform: translate(8px, -5px) rotate(3deg);
    opacity: 0.07;
  }
`;

const SplatterLayer = styled.div`
  position: absolute;
  inset: 0;
  overflow: hidden;
`;

const Splatter = styled.div<{ $x: number; $y: number; $size: number; $color: string; $delay: number }>`
  position: absolute;
  left: ${({ $x }) => $x}%;
  top: ${({ $y }) => $y}%;
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  border-radius: 50%;
  background: ${({ $color }) => $color};
  opacity: 0.06;
  filter: blur(${({ $size }) => $size * 0.3}px);
  animation: ${driftAnimation} ${({ $delay }) => 15 + $delay * 5}s ease-in-out infinite;
  animation-delay: ${({ $delay }) => $delay}s;
`;

// Brush stroke decorative element
const BrushStrokeLayer = styled.div`
  position: absolute;
  bottom: 80px;
  right: 40px;
  width: 200px;
  height: 4px;
  background: linear-gradient(
    90deg,
    transparent,
    var(--accent) 30%,
    var(--rose) 60%,
    transparent
  );
  opacity: 0.12;
  transform: rotate(-3deg);
  border-radius: 2px;
`;

// Vignette for depth
const VignetteLayer = styled.div`
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at center, transparent 30%, rgba(5, 4, 4, 0.5) 100%);
`;

// Grid overlay - subtle studio floor reference
const GridLayer = styled.div`
  position: absolute;
  inset: 0;
  opacity: 0.015;
  background-image:
    linear-gradient(var(--border-subtle) 1px, transparent 1px),
    linear-gradient(90deg, var(--border-subtle) 1px, transparent 1px);
  background-size: 60px 60px;
`;

export function Wallpaper() {
  const splatters = [
    { x: 15, y: 20, size: 80, color: 'var(--accent)', delay: 0 },
    { x: 75, y: 15, size: 60, color: 'var(--rose)', delay: 2 },
    { x: 85, y: 70, size: 100, color: 'var(--ochre)', delay: 4 },
    { x: 25, y: 80, size: 50, color: 'var(--accent)', delay: 1 },
    { x: 60, y: 50, size: 70, color: 'var(--rose)', delay: 3 },
  ];

  return (
    <WallpaperContainer>
      <AmbientLayer />
      <CanvasLayer />
      <GridLayer />
      <GalleryWireLayer />
      <EaselLayer />
      <SplatterLayer>
        {splatters.map((splatter, index) => (
          <Splatter
            key={index}
            $x={splatter.x}
            $y={splatter.y}
            $size={splatter.size}
            $color={splatter.color}
            $delay={splatter.delay}
          />
        ))}
      </SplatterLayer>
      <BrushStrokeLayer />
      <VignetteLayer />
    </WallpaperContainer>
  );
}
