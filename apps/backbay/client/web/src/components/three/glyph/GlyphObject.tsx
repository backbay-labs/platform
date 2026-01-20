import { PointMaterial, Points, useAnimations, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Color, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { GlyphObjectProps } from './types';
import { useGlyphAudio } from './useGlyphAudio';
import { useGlyphController } from './useGlyphController';
import { useGlyphEmotion } from './useGlyphEmotion';
import { useGlyphHaptics } from './useGlyphHaptics';

/** Maximum particle count for buffer allocation */
const MAX_PARTICLES = 100;
/** Minimum radius particles spawn at */
const PARTICLE_MIN_RADIUS = 1.2;
/** Maximum radius particles spawn at */
const PARTICLE_MAX_RADIUS = 1.7;
/** Radius at which particles reset (too far) */
const PARTICLE_OUTER_BOUND = 2.5;
/** Radius at which particles reset (too close) */
const PARTICLE_INNER_BOUND = 0.8;

/** Linear interpolation helper */
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

const DEFAULT_GLYPH_URL = '/models/glyph.glb';

const GLYPH_COLORS = {
  core: '#f2c96b',
  coreEmissive: '#d4a84b',
  ring: '#6b8cbe',
  ringEmissive: '#9bb4e3',
  face: '#8a8f98',
  faceEmissive: '#dc143c',
  aura: '#e6d3a3',
  glow: '#d4a84b',
};

export const GlyphObject: React.FC<GlyphObjectProps> = ({
  state = 'idle',
  dimensions,
  visualState: directVisualState,
  scale = 1,
  position = [0, 0, 0],
  variant = 'sentinel',
  modelUrl,
  enableBlending = false,
  enableParticles,
  enableHaptics = false,
  hapticIntensity = 0.8,
  enableAudio = false,
  audioVolume = 0.2,
}) => {
  // Default enableParticles based on variant (sentinel = true, others = false)
  const showParticles = enableParticles ?? variant === 'sentinel';
  const rootRef = useRef<Group>(null);
  const timeOffset = useRef(Math.random() * Math.PI * 2);
  const coreMaterialsRef = useRef<MeshStandardMaterial[]>([]);
  const ringMeshesRef = useRef<Mesh[]>([]);

  // Particle system refs
  const particlesRef = useRef<THREE.Points>(null);

  // Face mesh refs for expression animation
  const browRef = useRef<Mesh | null>(null);
  const eyeLeftRef = useRef<Mesh | null>(null);
  const eyeRightRef = useRef<Mesh | null>(null);

  // Store original positions so expression offsets are additive
  const browOriginalY = useRef<number>(0);
  const eyeLeftOriginalPos = useRef<Vector3>(new Vector3());
  const eyeRightOriginalPos = useRef<Vector3>(new Vector3());
  const eyeLeftOriginalScale = useRef<number>(1);
  const eyeRightOriginalScale = useRef<number>(1);

  const { scene, animations } = useGLTF(modelUrl ?? DEFAULT_GLYPH_URL);
  const { actions } = useAnimations(animations, scene);
  const [contentOffset, setContentOffset] = useState(() => new Vector3());

  // Use emotion system for visual state
  const { dimensions: emotionDimensions, visualState } = useGlyphEmotion({
    state,
    dimensions,
    visualState: directVisualState,
  });

  const actionsMap = actions
    ? Object.fromEntries(
        Object.entries(actions).map(([key, value]) => [key, value === null ? undefined : value])
      )
    : {};

  // Pass AVO dimensions to controller for animation blending/speed modulation
  useGlyphController(state, actionsMap, {
    arousal: emotionDimensions.arousal,
    dimensions: emotionDimensions,
    enableBlending,
  });

  // Haptic feedback: map arousal to controller vibration
  // Returns pulse() for event-triggered feedback (e.g., state transitions)
  const { pulse: hapticPulse } = useGlyphHaptics(emotionDimensions.arousal, {
    enabled: enableHaptics,
    intensity: hapticIntensity,
  });

  // Audio feedback: map AVO dimensions to ambient audio (hum pitch, volume, stereo)
  // Audio must be initialized on user click due to browser autoplay policies
  const { initAudio } = useGlyphAudio(emotionDimensions, {
    enabled: enableAudio,
    masterVolume: audioVolume,
  });

  // Convert hue to color (HSL to hex)
  const coreColor = useMemo(() => {
    const hue = visualState.coreHue / 360;
    const saturation = visualState.coreSaturation;
    const lightness = 0.55;
    return new Color().setHSL(hue, saturation, lightness);
  }, [visualState.coreHue, visualState.coreSaturation]);

  const coreEmissiveColor = useMemo(() => {
    const hue = visualState.coreHue / 360;
    const saturation = visualState.coreSaturation * 0.9;
    const lightness = 0.4;
    return new Color().setHSL(hue, saturation, lightness);
  }, [visualState.coreHue, visualState.coreSaturation]);

  const emissiveBoost = variant === 'sentinel' ? 0.7 : variant === 'graph' ? 0.5 : 0.4;
  const haloOpacity = variant === 'sentinel' ? 0.22 : variant === 'graph' ? 0.18 : 0.16;

  useLayoutEffect(() => {
    if (!scene.userData.__glyphFlipped) {
      scene.rotation.y += Math.PI;
      scene.userData.__glyphFlipped = true;
    }
    if (!scene.userData.__glyphOffset) {
      scene.updateWorldMatrix(true, true);
      const sceneBox = new THREE.Box3();
      const coreBox = new THREE.Box3();
      let hasCore = false;

      scene.traverse((obj) => {
        if (!(obj instanceof Mesh)) return;
        sceneBox.expandByObject(obj);

        const meshName = (obj.name || '').toLowerCase();
        const materialName = Array.isArray(obj.material)
          ? obj.material.map((m) => (m?.name || '').toLowerCase()).join(' ')
          : (obj.material?.name || '').toLowerCase();
        const isCore =
          meshName.includes('core') ||
          meshName.includes('body') ||
          materialName.includes('core') ||
          materialName.includes('body');
        if (isCore) {
          coreBox.expandByObject(obj);
          hasCore = true;
        }
      });

      const box = hasCore && !coreBox.isEmpty() ? coreBox : sceneBox;
      if (!box.isEmpty()) {
        const center = new THREE.Vector3();
        box.getCenter(center);
        const offset = center.multiplyScalar(-1);
        scene.userData.__glyphOffset = offset;
        scene.position.set(0, 0, 0);
        setContentOffset(new Vector3(offset.x, offset.y, offset.z));
      }
    } else {
      const stored = scene.userData.__glyphOffset as Vector3;
      setContentOffset(new Vector3(stored.x, stored.y, stored.z));
    }

    const coreMaterials: MeshStandardMaterial[] = [];
    const ringMeshes: Mesh[] = [];

    scene.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;

      const mesh = obj;
      mesh.castShadow = false;
      mesh.receiveShadow = false;

      const mats = Array.isArray(mesh.material)
        ? (mesh.material as MeshStandardMaterial[])
        : [mesh.material as MeshStandardMaterial];

      const meshName = (mesh.name || '').toLowerCase();

      // Collect orbital ring meshes (Torus.041, Torus.042, etc.)
      if (meshName.includes('torus')) {
        ringMeshes.push(mesh);
      }

      // Collect face meshes for expression animation (ol_glyph_brow, ol_glyph_eye_l, ol_glyph_eye_r)
      if (meshName.includes('brow')) {
        browRef.current = mesh;
        browOriginalY.current = mesh.position.y;
      }
      if (meshName.includes('eye_l')) {
        eyeLeftRef.current = mesh;
        eyeLeftOriginalPos.current.copy(mesh.position);
        eyeLeftOriginalScale.current = mesh.scale.x; // Assume uniform scale
      }
      if (meshName.includes('eye_r')) {
        eyeRightRef.current = mesh;
        eyeRightOriginalPos.current.copy(mesh.position);
        eyeRightOriginalScale.current = mesh.scale.x;
      }

      mats.forEach((m) => {
        if (!m) return;

        const name = (m.name || '').toLowerCase();

        const isCore = name.includes('core') || meshName.includes('core') || name.includes('body');
        const isFace =
          name.includes('eye') ||
          name.includes('brow') ||
          meshName.includes('eye') ||
          meshName.includes('face');
        const isRingLike =
          name.includes('ring') ||
          name.includes('orbit') ||
          meshName.includes('ring') ||
          meshName.includes('orbit');

        m.flatShading = false;
        m.metalness = 0.2;
        m.roughness = 0.55;
        m.emissive.set('#000000');
        m.emissiveIntensity = 0;

        if (isCore) {
          // Store reference for reactive updates
          coreMaterials.push(m);
          m.color.set(GLYPH_COLORS.core);
          m.emissive.set(GLYPH_COLORS.coreEmissive);
          m.emissiveIntensity = 0.35 * emissiveBoost + 0.15;
          m.roughness = 0.45;
        } else if (isRingLike) {
          m.color.set(GLYPH_COLORS.ring);
          m.emissive.set(GLYPH_COLORS.ringEmissive);
          m.emissiveIntensity = 0.9 * emissiveBoost + 0.2;
          m.roughness = 0.25;
          m.toneMapped = false;
        } else if (isFace) {
          m.color.set(GLYPH_COLORS.face);
          m.emissive.set(GLYPH_COLORS.faceEmissive);
          m.emissiveIntensity = 0.25 * emissiveBoost + 0.15;
          m.roughness = 0.7;
        }

        m.needsUpdate = true;
      });
    });

    coreMaterialsRef.current = coreMaterials;
    ringMeshesRef.current = ringMeshes;
  }, [scene, emissiveBoost]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() + timeOffset.current;
    if (!rootRef.current) return;

    // Apply breathing animation scaled by visualState.breathingRate
    const breathingSpeed = visualState.breathingRate * 0.5;
    const breathingAmplitude = visualState.breathingAmplitude * 1.5;

    rootRef.current.rotation.x = (0.04 + breathingAmplitude) * Math.sin(t * breathingSpeed);
    rootRef.current.rotation.y = 0.03 * Math.cos(t * 0.25);

    // Apply emotion-driven colors and emissive to core materials
    coreMaterialsRef.current.forEach((m) => {
      m.color.copy(coreColor);
      m.emissive.copy(coreEmissiveColor);
      m.emissiveIntensity = visualState.emissiveIntensity * emissiveBoost + 0.15;
      m.needsUpdate = true;
    });

    // Apply per-ring rotation and tilt from visualState
    const ringCount = ringMeshesRef.current.length;
    const tiltRadians = (visualState.ringTilt * Math.PI) / 180; // Convert degrees to radians
    ringMeshesRef.current.forEach((ring, i) => {
      // Offset each ring's rotation phase so they don't all spin identically
      const phaseOffset = ringCount > 0 ? (i / ringCount) * Math.PI * 2 : 0;
      ring.rotation.y = t * visualState.ringRotationSpeed + phaseOffset;
      ring.rotation.x = tiltRadians;
    });

    // ──────────────────────────────────────────────────────────────────────────
    // Face Expressions: Drive eye/brow meshes from AVO dimensions
    // ──────────────────────────────────────────────────────────────────────────
    const { arousal, valence, openness } = emotionDimensions;

    // Brow Y position: Low valence (distress) → down, High valence (happy) → up
    // Range: -0.05 to +0.05 units offset from original Y
    if (browRef.current) {
      const browOffset = lerp(-0.05, 0.05, valence);
      browRef.current.position.y = browOriginalY.current + browOffset;
    }

    // Eye scale: Low arousal → smaller (0.9), High arousal → wider (1.1)
    // Eye X position: Low openness (receptive) → look inward, High openness → look outward
    // Left eye: inward = positive X, outward = negative X (eyes converge inward)
    // Right eye: inward = negative X, outward = positive X (mirror of left)
    if (eyeLeftRef.current) {
      const eyeScale = lerp(0.9, 1.1, arousal) * eyeLeftOriginalScale.current;
      eyeLeftRef.current.scale.setScalar(eyeScale);

      // Low openness → +0.02 (inward), High openness → -0.02 (outward)
      const eyeXOffset = lerp(0.02, -0.02, openness);
      eyeLeftRef.current.position.x = eyeLeftOriginalPos.current.x + eyeXOffset;
    }

    if (eyeRightRef.current) {
      const eyeScale = lerp(0.9, 1.1, arousal) * eyeRightOriginalScale.current;
      eyeRightRef.current.scale.setScalar(eyeScale);

      // Right eye mirrors left: Low openness → -0.02 (inward), High openness → +0.02 (outward)
      const eyeXOffset = lerp(-0.02, 0.02, openness);
      eyeRightRef.current.position.x = eyeRightOriginalPos.current.x + eyeXOffset;
    }
  });

  // Apply scaleFactor from visualState to overall scale
  const emotionScale = scale * visualState.scaleFactor;

  // Glow color follows emotion hue
  const glowColor = useMemo(() => {
    const hue = visualState.coreHue / 360;
    return new Color().setHSL(hue, 0.6, 0.5);
  }, [visualState.coreHue]);

  // Generate initial particle positions in a sphere around the glyph
  const particlePositions = useMemo(() => {
    const positions = new Float32Array(MAX_PARTICLES * 3);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = PARTICLE_MIN_RADIUS + Math.random() * (PARTICLE_MAX_RADIUS - PARTICLE_MIN_RADIUS);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);
    }
    return positions;
  }, []);

  // Animate particles: radial flow based on openness, velocity based on arousal
  useFrame(() => {
    if (!showParticles || !particlesRef.current) return;

    const posAttr = particlesRef.current.geometry.attributes.position;
    const positions = posAttr.array as Float32Array;
    const flowDir = visualState.particleFlowDirection; // -1 (inward) to +1 (outward)
    const velocity = visualState.particleVelocity;
    const activeCount = visualState.particleCount;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const idx = i * 3;
      const x = positions[idx];
      const y = positions[idx + 1];
      const z = positions[idx + 2];

      // Calculate current radius
      const r = Math.sqrt(x * x + y * y + z * z);

      if (r < 0.001) continue; // Avoid division by zero

      // Normalize direction
      const nx = x / r;
      const ny = y / r;
      const nz = z / r;

      // Move particle radially based on flow direction and velocity
      // flowDir: -1 = inward, +1 = outward
      const movement = flowDir * velocity * 0.08;
      const newR = r + movement;

      // Update position
      positions[idx] = nx * newR;
      positions[idx + 1] = ny * newR;
      positions[idx + 2] = nz * newR;

      // Reset particle if it goes out of bounds or is beyond active count
      const shouldReset =
        newR > PARTICLE_OUTER_BOUND ||
        newR < PARTICLE_INNER_BOUND ||
        i >= activeCount;

      if (shouldReset) {
        // Respawn at random position in the particle shell
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const spawnR =
          PARTICLE_MIN_RADIUS + Math.random() * (PARTICLE_MAX_RADIUS - PARTICLE_MIN_RADIUS);
        positions[idx] = spawnR * Math.sin(phi) * Math.cos(theta);
        positions[idx + 1] = spawnR * Math.sin(phi) * Math.sin(theta);
        positions[idx + 2] = spawnR * Math.cos(phi);

        // For particles beyond active count, move them far away to hide
        if (i >= activeCount) {
          positions[idx] = 0;
          positions[idx + 1] = 0;
          positions[idx + 2] = 1000; // Move off-screen
        }
      }
    }

    posAttr.needsUpdate = true;
  });

  return (
    <group ref={rootRef} position={position} scale={emotionScale} onClick={initAudio}>
      <group position={contentOffset}>
        <pointLight
          position={[0, 0, 0.4]}
          intensity={(variant === 'sentinel' ? 0.9 : 0.6) * visualState.overallIntensity}
          distance={variant === 'sentinel' ? 4 : 3}
          decay={2}
          color={glowColor}
        />

        <primitive object={scene} />

        <mesh scale={1.08 * visualState.auraExpansion}>
          <sphereGeometry args={[1, 64, 32]} />
          <meshStandardMaterial
            transparent
            opacity={haloOpacity * visualState.overallIntensity}
            color={coreColor}
            emissive={coreEmissiveColor}
            emissiveIntensity={0.2 * emissiveBoost * visualState.emissiveIntensity}
            roughness={0.85}
            metalness={0}
          />
        </mesh>

        {/* Particle system - responds to AVO dimensions */}
        {showParticles && (
          <Points
            ref={particlesRef}
            positions={particlePositions}
            stride={3}
            frustumCulled={false}
          >
            <PointMaterial
              transparent
              color={glowColor}
              size={0.035}
              sizeAttenuation={true}
              depthWrite={false}
              opacity={0.65 * visualState.overallIntensity}
              toneMapped={false}
            />
          </Points>
        )}
      </group>
    </group>
  );
};

useGLTF.preload(DEFAULT_GLYPH_URL);
