'use client';

/**
 * TheaterAtmosphere - R3F particle system for theater Canvas
 *
 * Ports useEpochParticles logic to React Three Fiber using @react-three/drei
 * Points and PointMaterial for GPU-accelerated particle rendering.
 *
 * Features:
 * - Reads Epoch CSS variables (--epoch-glow, --epoch-energy, --epoch-tempo)
 * - Optional audio-reactive modulation via AudioReactiveData prop
 * - Tempo-synced pulsing with beat detection
 * - Energy-scaled particle count and velocity
 */

import { PointMaterial, Points } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, useEffect, useState } from 'react';
import * as THREE from 'three';
import type { AudioReactiveData } from '../apps/Baia/atmosphere/useAudioReactive';

export interface TheaterAtmosphereProps {
  /** Audio reactive data for bass/mid/treble/beat modulation */
  audioData?: AudioReactiveData | null;
  /** Base particle count (default ~300, scales with energy) */
  particleCount?: number;
  /** Base opacity for particles (default 0.6) */
  opacity?: number;
}

interface EpochValues {
  energy: number;
  tempoBpm: number;
  glowColor: string;
}

/** Particle radius range in 3D units */
const PARTICLE_SIZE_MIN = 0.02;
const PARTICLE_SIZE_MAX = 0.06;

/** Drift velocity range */
const VELOCITY_MIN = 0.002;
const VELOCITY_MAX = 0.008;

/** Bounding box for particle respawn */
const BOUNDS = {
  x: 10,
  y: 6,
  z: 8,
};

/**
 * Parse Epoch CSS variables from document root
 */
function parseEpochValues(): EpochValues {
  if (typeof document === 'undefined') {
    return { energy: 0.5, tempoBpm: 60, glowColor: '#7b2cbf' };
  }

  const style = getComputedStyle(document.documentElement);

  const energyStr = style.getPropertyValue('--epoch-energy').trim();
  const tempoStr = style.getPropertyValue('--epoch-tempo').trim();
  let glowColor = style.getPropertyValue('--epoch-glow').trim() || '#7b2cbf';

  // Strip alpha from rgba/hsla for Three.js Color
  if (glowColor.includes('rgba')) {
    const match = glowColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (match) {
      glowColor = `rgb(${match[1]}, ${match[2]}, ${match[3]})`;
    }
  }

  const energy = parseFloat(energyStr) || 0.5;
  const tempoBpm = parseFloat(tempoStr) || 60;

  return { energy, tempoBpm, glowColor };
}

/**
 * Convert hex color to THREE.Color compatible format
 */
function parseColorToHex(colorStr: string): string {
  // If already hex, return as-is
  if (colorStr.startsWith('#')) {
    // Strip alpha if present (#rrggbbaa -> #rrggbb)
    return colorStr.length === 9 ? colorStr.slice(0, 7) : colorStr;
  }

  // Try to parse rgb/rgba
  const rgbMatch = colorStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (rgbMatch) {
    const r = parseInt(rgbMatch[1], 10).toString(16).padStart(2, '0');
    const g = parseInt(rgbMatch[2], 10).toString(16).padStart(2, '0');
    const b = parseInt(rgbMatch[3], 10).toString(16).padStart(2, '0');
    return `#${r}${g}${b}`;
  }

  // Fallback
  return '#7b2cbf';
}

interface ParticleData {
  velocities: Float32Array;
  phases: Float32Array;
  baseOpacities: Float32Array;
  sizes: Float32Array;
}

export const TheaterAtmosphere: React.FC<TheaterAtmosphereProps> = ({
  audioData = null,
  particleCount = 300,
  opacity = 0.6,
}) => {
  const pointsRef = useRef<THREE.Points>(null);
  const materialRef = useRef<THREE.PointsMaterial>(null);
  const startTimeRef = useRef<number>(0);

  // Store epoch values in state for color updates
  const [epochColor, setEpochColor] = useState('#7b2cbf');

  // Poll epoch values periodically for CSS variable changes
  useEffect(() => {
    const updateColor = () => {
      const { glowColor } = parseEpochValues();
      setEpochColor(parseColorToHex(glowColor));
    };

    updateColor();
    const interval = setInterval(updateColor, 1000);
    return () => clearInterval(interval);
  }, []);

  // Generate initial particle positions and metadata
  const { positions, particleData } = useMemo(() => {
    const { energy } = parseEpochValues();
    // Scale particle count with energy (70%-130% of base)
    const count = Math.floor(particleCount * (0.7 + energy * 0.6));

    const pos = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const baseOpacities = new Float32Array(count);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // Random position within bounds
      pos[i * 3] = (Math.random() - 0.5) * BOUNDS.x * 2;
      pos[i * 3 + 1] = (Math.random() - 0.5) * BOUNDS.y * 2;
      pos[i * 3 + 2] = (Math.random() - 0.5) * BOUNDS.z * 2;

      // Random velocity direction
      const angle = Math.random() * Math.PI * 2;
      const elevation = (Math.random() - 0.5) * Math.PI;
      const speed = VELOCITY_MIN + Math.random() * (VELOCITY_MAX - VELOCITY_MIN);

      velocities[i * 3] = Math.cos(angle) * Math.cos(elevation) * speed;
      velocities[i * 3 + 1] = Math.sin(elevation) * speed;
      velocities[i * 3 + 2] = Math.sin(angle) * Math.cos(elevation) * speed;

      // Phase offset for tempo sync (0-1)
      phases[i] = Math.random();

      // Base opacity variation
      baseOpacities[i] = 0.3 + Math.random() * 0.7;

      // Size variation
      sizes[i] = PARTICLE_SIZE_MIN + Math.random() * (PARTICLE_SIZE_MAX - PARTICLE_SIZE_MIN);
    }

    return {
      positions: pos,
      particleData: {
        velocities,
        phases,
        baseOpacities,
        sizes,
      } as ParticleData,
    };
  }, [particleCount]);

  // Animation frame
  useFrame(({ clock }) => {
    if (!pointsRef.current || !materialRef.current) return;

    const time = clock.getElapsedTime();
    if (startTimeRef.current === 0) {
      startTimeRef.current = time;
    }

    const { energy, tempoBpm } = parseEpochValues();
    const elapsed = (time - startTimeRef.current) * 1000; // ms

    // Calculate beat phase (0-1 repeating)
    const beatDuration = 60000 / tempoBpm;
    const beatPhase = (elapsed % beatDuration) / beatDuration;

    // Audio-reactive modulation
    const audioActive = audioData?.isActive ?? false;
    const bassBoost = audioActive ? 1 + (audioData?.bass ?? 0) * 0.8 : 1;
    const midBoost = audioActive ? 1 + (audioData?.mid ?? 0) * 0.5 : 1;
    const trebleBoost = audioActive ? 1 + (audioData?.treble ?? 0) * 0.3 : 1;
    const audioBeat = audioActive && audioData?.beat;

    // Update particle positions
    const posAttr = pointsRef.current.geometry.attributes.position;
    const positions = posAttr.array as Float32Array;
    const { velocities, phases, baseOpacities } = particleData;

    const speedMultiplier = (0.5 + energy * 1.0) * bassBoost;

    let totalOpacity = 0;
    const count = positions.length / 3;

    for (let i = 0; i < count; i++) {
      const idx = i * 3;

      // Update position with velocity
      positions[idx] += velocities[idx] * speedMultiplier;
      positions[idx + 1] += velocities[idx + 1] * speedMultiplier;
      positions[idx + 2] += velocities[idx + 2] * speedMultiplier;

      // Wrap around edges
      if (positions[idx] > BOUNDS.x) positions[idx] = -BOUNDS.x;
      if (positions[idx] < -BOUNDS.x) positions[idx] = BOUNDS.x;
      if (positions[idx + 1] > BOUNDS.y) positions[idx + 1] = -BOUNDS.y;
      if (positions[idx + 1] < -BOUNDS.y) positions[idx + 1] = BOUNDS.y;
      if (positions[idx + 2] > BOUNDS.z) positions[idx + 2] = -BOUNDS.z;
      if (positions[idx + 2] < -BOUNDS.z) positions[idx + 2] = BOUNDS.z;

      // Calculate pulsed opacity for averaging
      const particleBeatPhase = (beatPhase + phases[i]) % 1;
      const pulseValue = Math.cos(particleBeatPhase * Math.PI * 2) * 0.5 + 0.5;
      const beatBoost = audioBeat ? 0.3 : 0;
      const particleOpacity = Math.min(
        1,
        (baseOpacities[i] * opacity + pulseValue * 0.25 + beatBoost) * trebleBoost
      );
      totalOpacity += particleOpacity;
    }

    posAttr.needsUpdate = true;

    // Update material opacity (average of all particles, modified by mid)
    const avgOpacity = (totalOpacity / count) * midBoost;
    materialRef.current.opacity = Math.min(1, avgOpacity);

    // Size modulation with mid frequencies
    materialRef.current.size = (PARTICLE_SIZE_MIN + PARTICLE_SIZE_MAX) / 2 * midBoost;
  });

  // Create color from epoch value
  const color = useMemo(() => new THREE.Color(epochColor), [epochColor]);

  return (
    <Points
      ref={pointsRef}
      positions={positions}
      stride={3}
      frustumCulled={false}
    >
      <PointMaterial
        ref={materialRef}
        transparent
        color={color}
        size={(PARTICLE_SIZE_MIN + PARTICLE_SIZE_MAX) / 2}
        sizeAttenuation={true}
        depthWrite={false}
        opacity={opacity}
        toneMapped={false}
        blending={THREE.AdditiveBlending}
      />
    </Points>
  );
};

export default TheaterAtmosphere;
