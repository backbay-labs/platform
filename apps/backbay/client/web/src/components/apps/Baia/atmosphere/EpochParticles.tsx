'use client';

/**
 * EpochParticles - Ambient floating particle background
 *
 * A full-viewport canvas layer that renders tempo-synced particles.
 * Positioned absolutely at z-index 0, behind all other UI elements.
 * Uses --epoch-* CSS variables for color and timing.
 */

import { useRef, memo } from 'react';
import styled from 'styled-components';
import { useEpochParticles, type ParticleConfig } from './useEpochParticles';

const ParticleCanvas = styled.canvas`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 0;
  pointer-events: none;
`;

export interface EpochParticlesProps {
  /** Optional custom particle configuration */
  config?: Partial<ParticleConfig>;
  /** Optional className for additional styling */
  className?: string;
  /** Test ID for testing */
  'data-testid'?: string;
}

/**
 * EpochParticles renders a canvas-based particle system
 * that syncs with the current epoch's tempo and energy.
 *
 * Particles:
 * - Float slowly with drift velocity
 * - Pulse opacity on the beat (synced to --epoch-beat-duration)
 * - Scale in count and speed with --epoch-energy
 * - Use --epoch-glow for color
 */
export const EpochParticles = memo(function EpochParticles({
  config,
  className,
  'data-testid': testId = 'epoch-particles',
}: EpochParticlesProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEpochParticles(canvasRef, config);

  return (
    <ParticleCanvas
      ref={canvasRef}
      className={className}
      data-testid={testId}
      aria-hidden="true"
    />
  );
});

export default EpochParticles;
