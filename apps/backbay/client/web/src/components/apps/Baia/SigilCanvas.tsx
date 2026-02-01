'use client';

import { useEffect, useRef, useState, useMemo } from 'react';
import styled, { keyframes, css } from 'styled-components';
import type { SigilGeometry, SigilPalette } from '@/lib/sigil/types';
import { PALETTE_COLORS } from '@/lib/sigil/types';

interface AudioReactiveState {
  /** Frequency data from analyser (32 bins) */
  frequencyData: Uint8Array;
  /** Whether audio is currently playing */
  isPlaying: boolean;
  /** Whether shimmer layer is active (rare+) */
  shimmerActive: boolean;
  /** Whether LFO is active (legendary+) */
  lfoActive: boolean;
}

interface SigilCanvasProps {
  geometry: SigilGeometry | null;
  palette: SigilPalette;
  isGenerating: boolean;
  showAnimation: boolean;
  onAnimationComplete?: () => void;
  /** Audio state for reactive visuals */
  audioState?: AudioReactiveState | null;
}

// Breathing animation for idle state
const breathe = keyframes`
  0%, 100% {
    transform: scale(1);
    filter: drop-shadow(0 0 8px var(--glow-color));
  }
  50% {
    transform: scale(1.02);
    filter: drop-shadow(0 0 16px var(--glow-color));
  }
`;

// Subtle rotation for contemplation
const rotate = keyframes`
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
`;

// Path drawing animation
const drawPath = keyframes`
  from {
    stroke-dashoffset: var(--path-length);
  }
  to {
    stroke-dashoffset: 0;
  }
`;

// Node fade-in
const fadeIn = keyframes`
  from {
    opacity: 0;
    transform: scale(0);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
`;

// Glow pulse for special nodes
const glowPulse = keyframes`
  0%, 100% {
    filter: drop-shadow(0 0 2px var(--glow-color));
  }
  50% {
    filter: drop-shadow(0 0 8px var(--glow-color));
  }
`;

// Shimmer sparkle effect for rare+ sigils
const shimmerSparkle = keyframes`
  0%, 100% {
    opacity: 0.3;
    filter: blur(0px);
  }
  50% {
    opacity: 0.8;
    filter: blur(1px);
  }
`;

/**
 * Compute audio metrics from frequency data
 * Returns normalized values (0-1) for bass, mid, treble, and overall energy
 */
function useAudioMetrics(audioState?: AudioReactiveState | null) {
  return useMemo(() => {
    if (!audioState?.isPlaying || !audioState.frequencyData?.length) {
      return { bass: 0, mid: 0, treble: 0, energy: 0 };
    }

    const data = audioState.frequencyData;
    const len = data.length;

    // Split into frequency bands
    const bassEnd = Math.floor(len * 0.2);
    const midEnd = Math.floor(len * 0.6);

    let bassSum = 0;
    let midSum = 0;
    let trebleSum = 0;

    for (let i = 0; i < len; i++) {
      const val = data[i] / 255;
      if (i < bassEnd) bassSum += val;
      else if (i < midEnd) midSum += val;
      else trebleSum += val;
    }

    const bass = bassSum / bassEnd;
    const mid = midSum / (midEnd - bassEnd);
    const treble = trebleSum / (len - midEnd);
    const energy = (bass + mid + treble) / 3;

    return { bass, mid, treble, energy };
  }, [audioState?.frequencyData, audioState?.isPlaying]);
}

const Container = styled.div`
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.bgVoid};
  position: relative;
  overflow: hidden;
`;

const SvgWrapper = styled.div<{
  $isIdle: boolean;
  $glowColor: string;
  $audioEnergy: number;
  $isAudioPlaying: boolean;
}>`
  --glow-color: ${props => props.$glowColor};
  --audio-energy: ${props => props.$audioEnergy};
  --glow-intensity: ${props => props.$isAudioPlaying ? 8 + props.$audioEnergy * 24 : 8}px;
  --scale-boost: ${props => props.$isAudioPlaying ? 1 + props.$audioEnergy * 0.03 : 1};

  ${props => props.$isIdle && !props.$isAudioPlaying && css`
    animation: ${breathe} 4s ease-in-out infinite;
  `}

  ${props => props.$isAudioPlaying && css`
    transform: scale(var(--scale-boost));
    filter: drop-shadow(0 0 var(--glow-intensity) var(--glow-color));
    transition: transform 0.05s ease-out, filter 0.05s ease-out;
  `}
`;

const StyledSvg = styled.svg<{ $isRotating: boolean }>`
  display: block;

  ${props => props.$isRotating && css`
    animation: ${rotate} 120s linear infinite;
  `}
`;

const AnimatedPath = styled.path<{
  $delay: number;
  $duration: number;
  $pathLength: number;
  $isAnimating: boolean;
}>`
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;

  ${props => props.$isAnimating && css`
    --path-length: ${props.$pathLength};
    stroke-dasharray: ${props.$pathLength};
    stroke-dashoffset: ${props.$pathLength};
    animation: ${drawPath} ${props.$duration}ms ease-out ${props.$delay}ms forwards;
  `}
`;

const AnimatedCircle = styled.circle<{
  $delay: number;
  $duration: number;
  $isAnimating: boolean;
  $hasGlow: boolean;
}>`
  ${props => props.$isAnimating && css`
    opacity: 0;
    animation: ${fadeIn} ${props.$duration}ms ease-out ${props.$delay}ms forwards;
  `}

  ${props => props.$hasGlow && css`
    animation: ${glowPulse} 2s ease-in-out infinite;
  `}
`;

const Placeholder = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  color: ${({ theme }) => theme.colors.textDim};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  text-align: center;
`;

const PlaceholderIcon = styled.div`
  font-size: 48px;
  opacity: 0.3;
`;

// Shimmer overlay for rare+ sigils when audio is playing
const ShimmerOverlay = styled.div<{
  $treble: number;
  $isActive: boolean;
  $glowColor: string;
}>`
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: ${props => props.$isActive ? 0.15 + props.$treble * 0.25 : 0};
  background: radial-gradient(
    ellipse at center,
    ${props => props.$glowColor}44 0%,
    transparent 70%
  );
  mix-blend-mode: screen;
  animation: ${shimmerSparkle} ${props => 2 - props.$treble}s ease-in-out infinite;
  transition: opacity 0.1s ease-out;
`;

// LFO breathing ring for legendary+ sigils
const LfoRing = styled.div<{
  $bass: number;
  $isActive: boolean;
  $glowColor: string;
}>`
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  opacity: ${props => props.$isActive ? 0.3 : 0};
  transition: opacity 0.3s ease;

  &::before {
    content: '';
    width: ${props => 280 + props.$bass * 40}px;
    height: ${props => 280 + props.$bass * 40}px;
    border-radius: 50%;
    border: 1px solid ${props => props.$glowColor};
    opacity: ${props => 0.3 + props.$bass * 0.4};
    box-shadow: 0 0 ${props => 4 + props.$bass * 12}px ${props => props.$glowColor};
    transition: all 0.08s ease-out;
  }
`;

export function SigilCanvas({
  geometry,
  palette,
  isGenerating,
  showAnimation,
  onAnimationComplete,
  audioState,
}: SigilCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [pathLengths, setPathLengths] = useState<Map<string, number>>(new Map());
  const [animationDone, setAnimationDone] = useState(false);

  const colors = PALETTE_COLORS[palette];

  // Audio-reactive metrics
  const audioMetrics = useAudioMetrics(audioState);
  const isAudioPlaying = audioState?.isPlaying ?? false;
  const shimmerActive = audioState?.shimmerActive ?? false;
  const lfoActive = audioState?.lfoActive ?? false;

  // Calculate path lengths for stroke animation
  useEffect(() => {
    if (!geometry || !svgRef.current) return;

    const lengths = new Map<string, number>();
    const paths = svgRef.current.querySelectorAll('path');

    paths.forEach((path) => {
      const id = path.getAttribute('data-id');
      if (id) {
        lengths.set(id, path.getTotalLength());
      }
    });

    setPathLengths(lengths);
  }, [geometry]);

  // Track animation completion
  useEffect(() => {
    if (!geometry || !showAnimation) return;

    const maxDelay = Math.max(
      ...geometry.paths.map(p => (p.delay ?? 0) + (p.duration ?? 400)),
      ...geometry.nodes.map(n => ((n as any).delay ?? 0) + ((n as any).duration ?? 300))
    );

    const timer = setTimeout(() => {
      setAnimationDone(true);
      onAnimationComplete?.();
    }, maxDelay + 100);

    return () => clearTimeout(timer);
  }, [geometry, showAnimation, onAnimationComplete]);

  // Reset animation state when geometry changes
  useEffect(() => {
    setAnimationDone(false);
  }, [geometry?.paths.length]);

  if (!geometry) {
    return (
      <Container>
        <Placeholder>
          <PlaceholderIcon>◈</PlaceholderIcon>
          <div>Enter your intention above</div>
          <div style={{ opacity: 0.5 }}>to generate your sigil</div>
        </Placeholder>
      </Container>
    );
  }

  const viewBox = `-${geometry.bounds.width / 2} -${geometry.bounds.height / 2} ${geometry.bounds.width} ${geometry.bounds.height}`;
  const isIdle = animationDone || !showAnimation;

  return (
    <Container>
      {/* LFO breathing ring - legendary+ */}
      <LfoRing
        $bass={audioMetrics.bass}
        $isActive={lfoActive && isAudioPlaying}
        $glowColor={colors.glow}
      />

      <SvgWrapper
        $isIdle={isIdle && !isGenerating}
        $glowColor={colors.glow}
        $audioEnergy={audioMetrics.energy}
        $isAudioPlaying={isAudioPlaying}
      >
        <StyledSvg
          ref={svgRef}
          width="100%"
          height="100%"
          viewBox={viewBox}
          style={{ maxWidth: '300px', maxHeight: '300px' }}
          $isRotating={isIdle}
        >
          {/* Glow filter */}
          <defs>
            <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="2" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Render paths */}
          <g filter="url(#glow)">
            {geometry.paths.map((path) => {
              const pathLength = pathLengths.get(path.id) || 200;

              return (
                <AnimatedPath
                  key={path.id}
                  data-id={path.id}
                  d={path.d}
                  stroke={path.type === 'glyph' ? colors.primary : colors.secondary}
                  strokeWidth={path.strokeWidth ?? 1.5}
                  $delay={path.delay ?? 0}
                  $duration={path.duration ?? 400}
                  $pathLength={pathLength}
                  $isAnimating={showAnimation && !animationDone}
                  style={{
                    opacity: showAnimation && !animationDone ? undefined : 1,
                    strokeDasharray: showAnimation && !animationDone ? undefined : 'none',
                    strokeDashoffset: showAnimation && !animationDone ? undefined : 0,
                  }}
                />
              );
            })}
          </g>

          {/* Render nodes */}
          <g>
            {geometry.nodes.map((node) => (
              <AnimatedCircle
                key={node.id}
                cx={node.position.x}
                cy={node.position.y}
                r={node.radius}
                fill={node.type === 'terminal' ? colors.primary : colors.secondary}
                $delay={(node as any).delay ?? 0}
                $duration={(node as any).duration ?? 300}
                $isAnimating={showAnimation && !animationDone}
                $hasGlow={node.glow ?? false}
                style={{
                  opacity: showAnimation && !animationDone ? undefined : 1,
                  filter: node.glow ? `drop-shadow(0 0 4px ${colors.glow})` : undefined,
                }}
              />
            ))}
          </g>
        </StyledSvg>
      </SvgWrapper>

      {/* Shimmer overlay - rare+ */}
      <ShimmerOverlay
        $treble={audioMetrics.treble}
        $isActive={shimmerActive && isAudioPlaying}
        $glowColor={colors.glow}
      />
    </Container>
  );
}
