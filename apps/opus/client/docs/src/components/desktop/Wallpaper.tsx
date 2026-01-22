'use client';

import styled, { keyframes } from 'styled-components';

const softPulse = keyframes`
  0%, 100% { opacity: 0.6; }
  50% { opacity: 0.8; }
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

// The PNG background image
const BackgroundImage = styled.div`
  position: absolute;
  inset: 0;
  background-image: url('/opus-bg.png');
  background-size: cover;
  background-position: right bottom;
  background-repeat: no-repeat;
`;

// Soft bloom/glow overlay to enhance the clinical light
const ClinicalBloom = styled.div`
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse 60% 50% at 85% 15%,
    rgba(212, 220, 232, 0.08) 0%,
    transparent 60%
  );
  animation: ${softPulse} 8s ease-in-out infinite;
`;

// Very subtle vignette to focus attention
const VignetteLayer = styled.div`
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse at center,
    transparent 40%,
    rgba(10, 18, 32, 0.4) 100%
  );
`;

// Ultra-faint grid overlay (surgical precision)
const GridOverlay = styled.div`
  position: absolute;
  inset: 0;
  opacity: 0.015;
  background-image:
    linear-gradient(var(--accent) 1px, transparent 1px),
    linear-gradient(90deg, var(--accent) 1px, transparent 1px);
  background-size: 40px 40px;
`;

export function Wallpaper() {
  return (
    <WallpaperContainer>
      <BackgroundImage />
      <ClinicalBloom />
      <GridOverlay />
      <VignetteLayer />
    </WallpaperContainer>
  );
}
