import { useAnimations, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import React, { useLayoutEffect, useRef } from 'react';
import { Group, Mesh, MeshStandardMaterial } from 'three';
import type { GlyphObjectProps } from './types';
import { useGlyphController } from './useGlyphController';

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
  scale = 1,
  position = [0, 0, 0],
  variant = 'sentinel',
  modelUrl,
}) => {
  const rootRef = useRef<Group>(null);
  const timeOffset = useRef(Math.random() * Math.PI * 2);

  const { scene, animations } = useGLTF(modelUrl ?? DEFAULT_GLYPH_URL);
  const { actions } = useAnimations(animations, scene);

  const actionsMap = actions
    ? Object.fromEntries(
        Object.entries(actions).map(([key, value]) => [key, value === null ? undefined : value])
      )
    : {};

  useGlyphController(state, actionsMap);

  const emissiveBoost = variant === 'sentinel' ? 0.7 : variant === 'graph' ? 0.5 : 0.4;
  const haloOpacity = variant === 'sentinel' ? 0.22 : variant === 'graph' ? 0.18 : 0.16;

  useLayoutEffect(() => {
    if (!scene.userData.__glyphFlipped) {
      scene.rotation.y += Math.PI;
      scene.userData.__glyphFlipped = true;
    }

    scene.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;

      const mesh = obj;
      mesh.castShadow = false;
      mesh.receiveShadow = false;

      const mats = Array.isArray(mesh.material)
        ? (mesh.material as MeshStandardMaterial[])
        : [mesh.material as MeshStandardMaterial];

      mats.forEach((m) => {
        if (!m) return;

        const name = (m.name || '').toLowerCase();
        const meshName = (mesh.name || '').toLowerCase();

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
  }, [scene, emissiveBoost]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() + timeOffset.current;
    if (!rootRef.current) return;

    rootRef.current.rotation.x = 0.04 * Math.sin(t * 0.3);
    rootRef.current.rotation.y = 0.03 * Math.cos(t * 0.25);
  });

  return (
    <group ref={rootRef} position={position} scale={scale}>
      <pointLight
        position={[0, 0, 0.4]}
        intensity={variant === 'sentinel' ? 0.9 : 0.6}
        distance={variant === 'sentinel' ? 4 : 3}
        decay={2}
        color={GLYPH_COLORS.glow}
      />

      <primitive object={scene} />

      <mesh scale={1.08}>
        <sphereGeometry args={[1, 64, 32]} />
        <meshStandardMaterial
          transparent
          opacity={haloOpacity}
          color={GLYPH_COLORS.aura}
          emissive={GLYPH_COLORS.coreEmissive}
          emissiveIntensity={0.2 * emissiveBoost}
          roughness={0.85}
          metalness={0}
        />
      </mesh>
    </group>
  );
};

useGLTF.preload(DEFAULT_GLYPH_URL);
