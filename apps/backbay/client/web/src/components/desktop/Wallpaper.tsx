'use client';

import styled, { keyframes, css } from 'styled-components';
import { useIntercepts } from '@/hooks/useIntercepts';
import { BackbayIcon } from '@/components/icons/BackbayIcon';

/**
 * 1) Slow ambient drift (you already have this)
 */
const drift = keyframes`
  0%, 100% { transform: translate(0, 0) scale(1); opacity: 0.28; }
  25%      { transform: translate(10px, -10px) scale(1.02); opacity: 0.36; }
  50%      { transform: translate(-5px, 5px) scale(0.99); opacity: 0.24; }
  75%      { transform: translate(-10px, -5px) scale(1.01); opacity: 0.32; }
`;

/**
 * 2) Beams shimmer: tiny drift + intensity breathing
 * Keep it subtle. This is the "real cathedral light" feel.
 */
const beams = keyframes`
  0%   { background-position: 0% 0%;   opacity: 0.18; filter: blur(2px) contrast(1.05); }
  40%  { background-position: 6% -3%;  opacity: 0.24; filter: blur(2.2px) contrast(1.1); }
  70%  { background-position: -4% 4%;  opacity: 0.16; filter: blur(1.8px) contrast(1.03); }
  100% { background-position: 0% 0%;   opacity: 0.18; filter: blur(2px) contrast(1.05); }
`;

/**
 * 3) Dust drift
 */
const dust = keyframes`
  0%   { transform: translate3d(0,0,0) scale(1); opacity: 0.10; }
  50%  { transform: translate3d(-2%,1%,0) scale(1.02); opacity: 0.14; }
  100% { transform: translate3d(0,0,0) scale(1); opacity: 0.10; }
`;

/**
 * 4) Blueprint scanline reveal: short pass (~300ms) every ~8–14s
 * We do this with an animation that is "idle" most of the time.
 */
const scan = keyframes`
  0%, 80%   { transform: translateX(-120%); opacity: 0; }
  82%       { opacity: 0.45; }
  87%       { transform: translateX(120%); opacity: 0.45; }
  90%       { opacity: 0; }
  100%      { opacity: 0; }
`;

const WallpaperContainer = styled.div`
  position: fixed;
  inset: 0;
  z-index: 0;
  background: ${({ theme }) => theme.colors.bgVoid};
  overflow: hidden;

  /* CSS vars for pointer-reactive effects */
  --mx: 0;
  --my: 0;

  /* helps "cinematic" */
  &:after {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: radial-gradient(ellipse 90% 70% at 50% 40%, transparent 0%, rgba(0,0,0,0.65) 70%, rgba(0,0,0,0.85) 100%);
  }
`;

const BackgroundImage = styled.div`
  position: absolute;
  inset: 0;
  background-image: url('/backbay-bg.png');
  background-position: right;
  background-repeat: no-repeat;
  opacity: 1;
`;

/**
 * Volumetric light rays layer:
 * - repeating-linear-gradient creates bands (slats)
 * - rotate to match your diagonal direction
 * - mix-blend-mode makes it feel like light, not paint
 * - Subtle pointer-reactive offset
 */
const BeamsLayer = styled.div`
  position: absolute;
  inset: -20%;
  pointer-events: none;

  /* Rotate to match your existing diagonal bands + pointer offset */
  transform: rotate(55deg) translate(calc(var(--mx) * 8px), calc(var(--my) * 6px));
  transition: transform 200ms ease-out;

  background-image: repeating-linear-gradient(
    90deg,
    rgba(212,168,75,0.00) 0px,
    rgba(212,168,75,0.00) 38px,
    rgba(212,168,75,0.06) 56px,
    rgba(212,168,75,0.00) 92px
  );

  background-size: 120% 120%;
  mix-blend-mode: screen;

  animation: ${beams} 48s ease-in-out infinite;
`;

/**
 * Atmospheric fog - responds to pointer position
 * Parallax drift makes the wallpaper feel "alive"
 */
const AtmosphericLayer = styled.div`
  position: absolute;
  inset: -50%;
  pointer-events: none;

  background:
    radial-gradient(ellipse 60% 50% at 78% 18%, ${({ theme }) => theme.colors.goldGlow} 0%, transparent 55%),
    radial-gradient(ellipse 70% 60% at 30% 35%, ${({ theme }) => theme.colors.steelGlow} 0%, transparent 55%),
    radial-gradient(ellipse 100% 100% at 50% 55%, ${({ theme }) => theme.colors.bgBase} 0%, ${({ theme }) => theme.colors.bgVoid} 72%);

  /* Pointer-reactive parallax: subtle drift based on mouse position */
  transform: translate(calc(var(--mx) * 24px), calc(var(--my) * 18px));
  transition: transform 150ms ease-out;

  animation: ${drift} 60s ease-in-out infinite;
  opacity: 0.55;
`;

/**
 * Dust motes:
 * Multiple radial gradients makes "specks"
 * Keep very subtle + pointer parallax
 */
const DustLayer = styled.div`
  position: absolute;
  inset: -30%;
  pointer-events: none;
  mix-blend-mode: screen;

  background:
    radial-gradient(circle at 20% 30%, rgba(255,255,255,0.08) 0px, transparent 2px),
    radial-gradient(circle at 55% 45%, rgba(255,255,255,0.06) 0px, transparent 2px),
    radial-gradient(circle at 75% 25%, rgba(255,255,255,0.05) 0px, transparent 2px),
    radial-gradient(circle at 35% 70%, rgba(255,255,255,0.04) 0px, transparent 2px),
    radial-gradient(circle at 85% 75%, rgba(255,255,255,0.05) 0px, transparent 2px);

  background-size: 240px 240px;
  filter: blur(0.6px);
  animation: ${dust} 28s ease-in-out infinite;
  opacity: 0.12;

  /* Slight pointer parallax */
  transform: translate(calc(var(--mx) * -12px), calc(var(--my) * -8px));
  transition: transform 180ms ease-out;
`;

/**
 * Blueprint scanline reveal:
 * a narrow vertical band that sweeps across and briefly "lifts" details.
 * This works best if your blueprint is already in the background image.
 */
const BlueprintScanline = styled.div<{ $enhanced: boolean }>`
  position: absolute;
  inset: 0;
  pointer-events: none;

  /* Narrow band with soft edges */
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(107,140,190,0.06) 45%,
    rgba(212,168,75,0.10) 50%,
    rgba(107,140,190,0.06) 55%,
    transparent 100%
  );

  width: 40%;
  filter: blur(1px);
  mix-blend-mode: screen;

  animation: ${scan} 18s cubic-bezier(0.4, 0.0, 0.2, 1) infinite;

  /* Enhanced mode - more visible scanline */
  ${({ $enhanced }) =>
    $enhanced &&
    css`
      background: linear-gradient(
        90deg,
        transparent 0%,
        rgba(107,140,190,0.12) 45%,
        rgba(212,168,75,0.18) 50%,
        rgba(107,140,190,0.12) 55%,
        transparent 100%
      );
      animation: ${scan} 14s cubic-bezier(0.4, 0.0, 0.2, 1) infinite;
    `}
`;

/**
 * Optional: If the grid reads too "computer UI", either remove it or make it "engraved".
 * This version is much fainter + bigger scale.
 */
const EngravedGridOverlay = styled.div<{ $enhanced: boolean }>`
  position: absolute;
  inset: 0;
  pointer-events: none;

  background-image:
    linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px);

  background-size: 128px 128px;
  opacity: 0.06;
  mix-blend-mode: overlay;
  transition: opacity 1s ease;

  /* Enhanced mode - more visible grid/blueprint */
  ${({ $enhanced }) =>
    $enhanced &&
    css`
      opacity: 0.12;
      background-size: 96px 96px;
    `}
`;

/**
 * Blueprint enhancement layer - appears when WALLPAPER_LAYER_2 is unlocked
 */
const BlueprintEnhancementLayer = styled.div<{ $visible: boolean }>`
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: ${({ $visible }) => ($visible ? 0.08 : 0)};
  transition: opacity 2s ease;
  mix-blend-mode: overlay;

  /* Subtle blueprint lines */
  background:
    repeating-linear-gradient(
      0deg,
      transparent,
      transparent 47px,
      rgba(107,140,190,0.15) 48px,
      transparent 49px
    ),
    repeating-linear-gradient(
      90deg,
      transparent,
      transparent 47px,
      rgba(107,140,190,0.15) 48px,
      transparent 49px
    );
`;

const Masthead = styled.div`
  position: absolute;
  right: 20px;
  bottom: 72px; /* clears taskbar */
  z-index: 1;
  pointer-events: none;

  opacity: 0.5;               /* watermark */
  mix-blend-mode: screen;      /* merges with wallpaper */
  filter: blur(0.2px);

  /* optional: keep it subtle on bright areas */
  background: radial-gradient(circle at 60% 60%, rgba(0,0,0,0.35), transparent 70%);
  padding: 18px 20px;
`;

const MastheadInner = styled.div`
  display: flex;
  align-items: center;
  gap: 14px;
`;

const Wordmark = styled.div`
  line-height: 1;
`;

const Backbay = styled.div`
  font-family: ${({ theme }) => theme.fonts.display}; /* Cinzel */
  letter-spacing: 0.22em;
  font-size: 34px;
  color: rgba(212, 168, 75, 0.85);
`;

const Industries = styled.div`
  margin-top: 10px;
  font-family: ${({ theme }) => theme.fonts.mono};    /* or Rajdhani */
  letter-spacing: 0.28em;
  font-size: 11px;
  color: rgba(212, 168, 75, 0.55);
`;


export function DesktopMasthead() {
  return (
    <Masthead>
      <MastheadInner>
        {/* inline your rosette svg here */}
        <BackbayIcon size={64} color="rgba(212,168,75,0.9)" />
        <Wordmark>
        <Backbay>BACKBAY</Backbay>
        <Industries>INDUSTRIES</Industries>
      </Wordmark>
      </MastheadInner>
    </Masthead>
  );
}


export function Wallpaper() {
  const { isUnlocked } = useIntercepts();
  const blueprintEnhanced = isUnlocked('WALLPAPER_LAYER_2');

  return (
    <WallpaperContainer>
      <BackgroundImage />
      <AtmosphericLayer />
      <BeamsLayer />
      <DustLayer />
      <BlueprintScanline $enhanced={blueprintEnhanced} />
      <EngravedGridOverlay $enhanced={blueprintEnhanced} />
      <BlueprintEnhancementLayer $visible={blueprintEnhanced} />
      <DesktopMasthead />
    </WallpaperContainer>
  );
}
