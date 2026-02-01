'use client';

/**
 * useEpochParticles - Tempo-synced particle system hook
 *
 * Creates floating particles that:
 * - Drift slowly with slight randomness
 * - Pulse opacity on beat (synced to --epoch-beat-duration)
 * - Scale count/speed with --epoch-energy
 * - Use --epoch-glow color
 * - React to audio data when provided (bass, mid, treble, beat)
 */

import { useRef, useCallback, useEffect, useState, useMemo, type RefObject } from 'react';
import type { AudioReactiveData } from './useAudioReactive';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  baseOpacity: number;
  phase: number; // 0-1, for tempo sync offset
}

export interface ParticleConfig {
  /** Base particle count (scales with energy) */
  baseCount: number;
  /** Min/max particle radius in px */
  radiusRange: [number, number];
  /** Min/max drift velocity in px/frame */
  velocityRange: [number, number];
  /** Opacity range */
  opacityRange: [number, number];
  /** Pulse amplitude (0-1) - how much opacity changes on beat */
  pulseAmplitude: number;
}

const DEFAULT_CONFIG: ParticleConfig = {
  baseCount: 300,
  radiusRange: [2, 6],
  velocityRange: [0.3, 0.8],
  opacityRange: [0.15, 0.5],
  pulseAmplitude: 0.25,
};

interface EpochValues {
  energy: number;
  tempoBpm: number;
  glowColor: string;
}

function parseEpochValues(): EpochValues {
  if (typeof document === 'undefined') {
    return { energy: 0.5, tempoBpm: 60, glowColor: '#7b2cbf66' };
  }

  const style = getComputedStyle(document.documentElement);

  const energyStr = style.getPropertyValue('--epoch-energy').trim();
  const tempoStr = style.getPropertyValue('--epoch-tempo').trim();
  const glowColor = style.getPropertyValue('--epoch-glow').trim() || '#7b2cbf66';

  const energy = parseFloat(energyStr) || 0.5;
  const tempoBpm = parseFloat(tempoStr) || 60;

  return { energy, tempoBpm, glowColor };
}

function createParticle(
  width: number,
  height: number,
  config: ParticleConfig
): Particle {
  const [minR, maxR] = config.radiusRange;
  const [minV, maxV] = config.velocityRange;
  const [minO, maxO] = config.opacityRange;

  const vMag = minV + Math.random() * (maxV - minV);
  const angle = Math.random() * Math.PI * 2;

  return {
    x: Math.random() * width,
    y: Math.random() * height,
    vx: Math.cos(angle) * vMag,
    vy: Math.sin(angle) * vMag,
    radius: minR + Math.random() * (maxR - minR),
    baseOpacity: minO + Math.random() * (maxO - minO),
    phase: Math.random(), // Random phase offset for varied pulsing
  };
}

export interface UseEpochParticlesOptions {
  /** Partial particle configuration */
  config?: Partial<ParticleConfig>;
  /** Audio reactive data for modulation */
  audioData?: AudioReactiveData | null;
}

export function useEpochParticles(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  configOrOptions: Partial<ParticleConfig> | UseEpochParticlesOptions = {}
) {
  // Support both old and new API
  const options = 'config' in configOrOptions || 'audioData' in configOrOptions
    ? configOrOptions as UseEpochParticlesOptions
    : { config: configOrOptions as Partial<ParticleConfig> };

  // Memoize config to prevent dependency changes on every render
  const configKey = useMemo(() => JSON.stringify(options.config), [options.config]);
  const fullConfig = useMemo(() => ({
    ...DEFAULT_CONFIG,
    ...options.config,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [configKey]);
  const particlesRef = useRef<Particle[]>([]);
  const animationRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const [isRunning, setIsRunning] = useState(false);

  // Store audio data in ref for animation loop access
  const audioDataRef = useRef<AudioReactiveData | null>(null);
  audioDataRef.current = options.audioData ?? null;

  // Use ref for running state to avoid dependency cycles in callbacks
  const isRunningRef = useRef(false);

  // Initialize particles
  const initParticles = useCallback((width: number, height: number) => {
    const { energy } = parseEpochValues();
    // Scale particle count with energy: 200-400 based on 0-1 energy
    const count = Math.floor(fullConfig.baseCount * (0.7 + energy * 0.6));

    particlesRef.current = Array.from({ length: count }, () =>
      createParticle(width, height, fullConfig)
    );
  }, [fullConfig]);

  // Animation loop
  const animate = useCallback((timestamp: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = canvas;
    const { energy, tempoBpm, glowColor } = parseEpochValues();

    // Get audio reactive data
    const audio = audioDataRef.current;
    const audioActive = audio?.isActive ?? false;

    // Calculate beat phase (0-1 repeating)
    if (startTimeRef.current === 0) {
      startTimeRef.current = timestamp;
    }
    const elapsed = timestamp - startTimeRef.current;
    const beatDuration = 60000 / tempoBpm;
    const beatPhase = (elapsed % beatDuration) / beatDuration;

    // Clear canvas
    ctx.clearRect(0, 0, width, height);

    // Audio-modulated parameters
    // Bass boosts speed, mid affects size, treble affects opacity
    const bassBoost = audioActive ? 1 + (audio?.bass ?? 0) * 0.8 : 1;
    const midBoost = audioActive ? 1 + (audio?.mid ?? 0) * 0.5 : 1;
    const trebleBoost = audioActive ? 1 + (audio?.treble ?? 0) * 0.3 : 1;
    const audioBeat = audioActive && audio?.beat;

    // Update and draw particles
    const particles = particlesRef.current;
    for (const p of particles) {
      // Update position with energy-scaled velocity + bass modulation
      const speedMultiplier = (0.5 + energy * 1.0) * bassBoost;
      p.x += p.vx * speedMultiplier;
      p.y += p.vy * speedMultiplier;

      // Wrap around edges (respawn on opposite side)
      if (p.x < -p.radius) p.x = width + p.radius;
      if (p.x > width + p.radius) p.x = -p.radius;
      if (p.y < -p.radius) p.y = height + p.radius;
      if (p.y > height + p.radius) p.y = -p.radius;

      // Calculate pulsed opacity
      // Each particle has a phase offset for varied pulsing
      const particleBeatPhase = (beatPhase + p.phase) % 1;
      // Smooth pulse: peaks at phase 0 and 1 (on beat)
      const pulseValue = Math.cos(particleBeatPhase * Math.PI * 2) * 0.5 + 0.5;
      // Boost opacity on audio beat
      const beatBoost = audioBeat ? 0.3 : 0;
      const opacity = Math.min(
        1,
        (p.baseOpacity + pulseValue * fullConfig.pulseAmplitude + beatBoost) * trebleBoost
      );

      // Dynamic radius based on mid frequencies
      const dynamicRadius = p.radius * midBoost;

      // Draw particle
      ctx.beginPath();
      ctx.arc(p.x, p.y, dynamicRadius, 0, Math.PI * 2);
      ctx.fillStyle = glowColor.replace(/[\d.]+\)$/, `${opacity})`);
      // If glow color doesn't have alpha, add it
      if (!glowColor.includes('rgba') && !glowColor.includes('hsla')) {
        ctx.fillStyle = hexToRgba(glowColor, opacity);
      }
      ctx.fill();

      // Add glow effect when audio is active and bass/energy is high
      if (audioActive && (audio?.bass ?? 0) > 0.5) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, dynamicRadius * 2, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(glowColor, opacity * 0.2);
        ctx.fill();
      }
    }

    animationRef.current = requestAnimationFrame(animate);
  }, [canvasRef, fullConfig]);

  // Start animation (for external control)
  const start = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || isRunningRef.current) return;

    // Set canvas size to match display size
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
    }

    initParticles(rect.width, rect.height);
    startTimeRef.current = 0;
    isRunningRef.current = true;
    setIsRunning(true);
    animationRef.current = requestAnimationFrame(animate);
  }, [canvasRef, initParticles, animate]);

  // Stop animation
  const stop = useCallback(() => {
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    isRunningRef.current = false;
    setIsRunning(false);
  }, []);

  // Resize handler
  const handleResize = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !isRunningRef.current) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
    }

    // Reinitialize particles for new size
    initParticles(rect.width, rect.height);
  }, [canvasRef, initParticles]);

  // Auto-start and cleanup - run once on mount
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || isRunningRef.current) return;

    // Set canvas size to match display size
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
    }

    initParticles(rect.width, rect.height);
    startTimeRef.current = 0;
    isRunningRef.current = true;
    setIsRunning(true);
    animationRef.current = requestAnimationFrame(animate);

    window.addEventListener('resize', handleResize);

    return () => {
      stop();
      window.removeEventListener('resize', handleResize);
    };
  }, [canvasRef, initParticles, animate, handleResize, stop]);

  return {
    isRunning,
    start,
    stop,
    particleCount: particlesRef.current.length,
  };
}

/**
 * Convert hex color to rgba
 */
function hexToRgba(hex: string, alpha: number): string {
  // Handle shorthand (#abc) and full (#aabbcc) hex
  let r = 0, g = 0, b = 0;

  if (hex.length === 4) {
    r = parseInt(hex[1] + hex[1], 16);
    g = parseInt(hex[2] + hex[2], 16);
    b = parseInt(hex[3] + hex[3], 16);
  } else if (hex.length === 7 || hex.length === 9) {
    r = parseInt(hex.slice(1, 3), 16);
    g = parseInt(hex.slice(3, 5), 16);
    b = parseInt(hex.slice(5, 7), 16);
  }

  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export default useEpochParticles;
