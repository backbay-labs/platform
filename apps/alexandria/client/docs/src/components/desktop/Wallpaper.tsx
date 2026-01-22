'use client';

import styled from 'styled-components';

const WallpaperContainer = styled.div`
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background: var(--bg-void);
`;

// Ambient glow layer
const AmbientLayer = styled.div`
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse 80% 40% at 50% 0%, rgba(201, 162, 39, 0.08) 0%, transparent 50%),
    radial-gradient(ellipse 60% 30% at 80% 20%, rgba(201, 162, 39, 0.05) 0%, transparent 40%),
    radial-gradient(ellipse 50% 40% at 20% 80%, rgba(139, 105, 20, 0.04) 0%, transparent 40%);
`;

// Subtle grid pattern reminiscent of library shelves
const GridLayer = styled.div`
  position: absolute;
  inset: 0;
  opacity: 0.03;
  background-image:
    linear-gradient(var(--border-subtle) 1px, transparent 1px),
    linear-gradient(90deg, var(--border-subtle) 1px, transparent 1px);
  background-size: 40px 40px;
`;

// Parchment texture overlay
const TextureLayer = styled.div`
  position: absolute;
  inset: 0;
  opacity: 0.02;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E");
`;

// Vignette effect
const VignetteLayer = styled.div`
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at center, transparent 40%, rgba(0, 0, 0, 0.4) 100%);
`;

// Book spine pattern on the left edge
const BookSpineLayer = styled.div`
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 60px;
  opacity: 0.1;
  background: repeating-linear-gradient(
    0deg,
    var(--accent) 0px,
    var(--accent) 2px,
    transparent 2px,
    transparent 80px
  );
  mask-image: linear-gradient(90deg, rgba(0,0,0,0.5) 0%, transparent 100%);
`;

export function Wallpaper() {
  return (
    <WallpaperContainer>
      <AmbientLayer />
      <GridLayer />
      <TextureLayer />
      <BookSpineLayer />
      <VignetteLayer />
    </WallpaperContainer>
  );
}
