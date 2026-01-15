'use client';

import styled, { keyframes } from 'styled-components';

const drift = keyframes`
  0%, 100% {
    transform: translate(0, 0) scale(1);
    opacity: 0.3;
  }
  25% {
    transform: translate(10px, -10px) scale(1.02);
    opacity: 0.4;
  }
  50% {
    transform: translate(-5px, 5px) scale(0.98);
    opacity: 0.25;
  }
  75% {
    transform: translate(-10px, -5px) scale(1.01);
    opacity: 0.35;
  }
`;

const WallpaperContainer = styled.div`
  position: fixed;
  inset: 0;
  z-index: 0;
  background: ${({ theme }) => theme.colors.bgVoid};
  overflow: hidden;
`;

const VignetteOverlay = styled.div`
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse at center,
    transparent 0%,
    transparent 30%,
    ${({ theme }) => theme.colors.bgVoid} 100%
  );
  pointer-events: none;
`;

const AtmosphericLayer = styled.div`
  position: absolute;
  inset: -50%;
  background:
    radial-gradient(
      ellipse 80% 60% at 20% 30%,
      ${({ theme }) => theme.colors.steelGlow} 0%,
      transparent 50%
    ),
    radial-gradient(
      ellipse 60% 80% at 80% 70%,
      ${({ theme }) => theme.colors.goldGlow} 0%,
      transparent 50%
    ),
    radial-gradient(
      ellipse 100% 100% at 50% 50%,
      ${({ theme }) => theme.colors.bgBase} 0%,
      ${({ theme }) => theme.colors.bgVoid} 70%
    );
  animation: ${drift} 60s ease-in-out infinite;
  opacity: 0.6;
`;

const GridOverlay = styled.div`
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(
      ${({ theme }) => theme.colors.borderSubtle}22 1px,
      transparent 1px
    ),
    linear-gradient(
      90deg,
      ${({ theme }) => theme.colors.borderSubtle}22 1px,
      transparent 1px
    );
  background-size: 64px 64px;
  opacity: 0.3;
`;

export function Wallpaper() {
  return (
    <WallpaperContainer>
      <AtmosphericLayer />
      <GridOverlay />
      <VignetteOverlay />
    </WallpaperContainer>
  );
}
