'use client';

import styled from 'styled-components';

const WallpaperContainer = styled.div`
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background: var(--bg-void);
`;

// Warm bronze ambient glow - clinical but warm
const AmbientLayer = styled.div`
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse 70% 35% at 50% 0%, rgba(184, 115, 51, 0.1) 0%, transparent 50%),
    radial-gradient(ellipse 50% 25% at 80% 25%, rgba(184, 115, 51, 0.06) 0%, transparent 40%),
    radial-gradient(ellipse 40% 35% at 15% 75%, rgba(154, 107, 50, 0.05) 0%, transparent 40%);
`;

// Clinical grid pattern - suggests precision and monitoring
const GridLayer = styled.div`
  position: absolute;
  inset: 0;
  opacity: 0.025;
  background-image:
    linear-gradient(var(--border-subtle) 1px, transparent 1px),
    linear-gradient(90deg, var(--border-subtle) 1px, transparent 1px);
  background-size: 48px 48px;
`;

// Subtle noise texture for depth
const TextureLayer = styled.div`
  position: absolute;
  inset: 0;
  opacity: 0.015;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E");
`;

// Vignette effect - focuses attention
const VignetteLayer = styled.div`
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at center, transparent 35%, rgba(0, 0, 0, 0.5) 100%);
`;

// EKG-style heartbeat line on the left edge - healthcare aesthetic
const HeartbeatLayer = styled.div`
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 100%;
  height: 100px;
  opacity: 0.04;
  background:
    repeating-linear-gradient(
      90deg,
      transparent 0px,
      transparent 60px,
      var(--accent) 60px,
      var(--accent) 62px,
      transparent 62px,
      transparent 80px,
      var(--accent) 80px,
      transparent 82px,
      transparent 85px,
      var(--accent) 85px,
      var(--accent) 87px,
      transparent 87px,
      transparent 120px
    );
  mask-image: linear-gradient(90deg, rgba(0,0,0,0.3) 0%, transparent 15%);
`;

// Cross/medical symbol pattern - subtle healthcare reference
const CrossPattern = styled.div`
  position: absolute;
  top: 40px;
  right: 40px;
  width: 60px;
  height: 60px;
  opacity: 0.03;

  &::before,
  &::after {
    content: '';
    position: absolute;
    background: var(--accent);
  }

  &::before {
    width: 20px;
    height: 60px;
    left: 20px;
    top: 0;
  }

  &::after {
    width: 60px;
    height: 20px;
    left: 0;
    top: 20px;
  }
`;

// Warm corner accent - suggests care and warmth
const WarmCorner = styled.div`
  position: absolute;
  bottom: 0;
  right: 0;
  width: 400px;
  height: 400px;
  opacity: 0.03;
  background: radial-gradient(
    circle at 100% 100%,
    var(--accent) 0%,
    transparent 70%
  );
`;

export function Wallpaper() {
  return (
    <WallpaperContainer>
      <AmbientLayer />
      <GridLayer />
      <TextureLayer />
      <HeartbeatLayer />
      <CrossPattern />
      <WarmCorner />
      <VignetteLayer />
    </WallpaperContainer>
  );
}
