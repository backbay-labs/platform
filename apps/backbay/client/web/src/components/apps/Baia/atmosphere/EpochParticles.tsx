'use client';

/**
 * EpochParticles - Ambient floating particle background
 *
 * A full-viewport canvas layer that renders tempo-synced particles.
 * Positioned absolutely at z-index 0, behind all other UI elements.
 * Uses --epoch-* CSS variables for color and timing.
 * Optionally reacts to audio data for enhanced visual effects.
 */

import { useRef, memo } from 'react';
import styled from 'styled-components';
import { useEpochParticles, type ParticleConfig } from './useEpochParticles';
import type { AudioReactiveData } from './useAudioReactive';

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
  /** Optional audio reactive data for audio-visual sync */
  audioData?: AudioReactiveData | null;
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
 * - React to audio (bass → speed, mid → size, treble → brightness)
 */
export const EpochParticles = memo(function EpochParticles({
  config,
  audioData,
  className,
  'data-testid': testId = 'epoch-particles',
}: EpochParticlesProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEpochParticles(canvasRef, { config, audioData });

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
