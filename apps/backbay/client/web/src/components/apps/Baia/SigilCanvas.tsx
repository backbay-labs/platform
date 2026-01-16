'use client';

import { useEffect, useRef, useState, useMemo } from 'react';
import styled, { keyframes, css } from 'styled-components';
import type { SigilGeometry, SigilPalette, SigilPath, SigilNode } from '@/lib/sigil/types';
import { PALETTE_COLORS } from '@/lib/sigil/types';

interface SigilCanvasProps {
  geometry: SigilGeometry | null;
  palette: SigilPalette;
  isGenerating: boolean;
  showAnimation: boolean;
  onAnimationComplete?: () => void;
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

const SvgWrapper = styled.div<{ $isIdle: boolean; $glowColor: string }>`
  --glow-color: ${props => props.$glowColor};

  ${props => props.$isIdle && css`
    animation: ${breathe} 4s ease-in-out infinite;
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

export function SigilCanvas({
  geometry,
  palette,
  isGenerating,
  showAnimation,
  onAnimationComplete,
}: SigilCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [pathLengths, setPathLengths] = useState<Map<string, number>>(new Map());
  const [animationDone, setAnimationDone] = useState(false);

  const colors = PALETTE_COLORS[palette];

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
      <SvgWrapper $isIdle={isIdle && !isGenerating} $glowColor={colors.glow}>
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
    </Container>
  );
}
