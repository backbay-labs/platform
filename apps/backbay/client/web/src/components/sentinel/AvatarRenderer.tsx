'use client';

/**
 * AvatarRenderer - Placeholder Three.js avatar for Sentinel
 *
 * This component renders a stylized avatar head using the GlyphObject.
 * It is designed to be driven by Avatar Forcing model output in the future.
 *
 * Future integration points:
 * - blendshapes: Record<string, number> for facial expressions (ARKit-compatible)
 *   e.g., { browInnerUp: 0.5, mouthSmile_L: 0.3, eyeWide_L: 0.2, ... }
 * - headPose: [rx, ry, rz] for head rotation in radians
 * - WebSocket connection: Real-time updates from Avatar Forcing inference server
 *   Expected message format: { blendshapes: Record<string, number>, headPose: [number, number, number], timestamp: number }
 */

import { Canvas, useFrame } from '@react-three/fiber';
import React, { useRef } from 'react';
import type { Group } from 'three';

import { GlyphObject } from '@/components/three/glyph/GlyphObject';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface AvatarRendererProps {
  /**
   * Whether the avatar is actively engaged (listening/speaking).
   * Affects animation intensity and glow.
   */
  isActive?: boolean;

  // Future props for Avatar Forcing integration:
  // blendshapes?: Record<string, number>;
  // headPose?: [number, number, number];
}

// -----------------------------------------------------------------------------
// Idle Animation Wrapper
// -----------------------------------------------------------------------------

interface IdleAnimationWrapperProps {
  isActive: boolean;
  children: React.ReactNode;
}

/**
 * Wraps the avatar with subtle idle animation.
 * Gentle rotation and breathing motion to keep the avatar feeling alive.
 */
function IdleAnimationWrapper({ isActive, children }: IdleAnimationWrapperProps) {
  const groupRef = useRef<Group>(null);
  const timeOffset = useRef(Math.random() * Math.PI * 2);

  useFrame(({ clock }) => {
    if (!groupRef.current) return;

    const t = clock.getElapsedTime() + timeOffset.current;

    // Breathing motion - gentle vertical oscillation
    const breathingSpeed = isActive ? 1.2 : 0.6;
    const breathingAmplitude = isActive ? 0.02 : 0.01;
    groupRef.current.position.y = Math.sin(t * breathingSpeed) * breathingAmplitude;

    // Subtle rotation - more pronounced when active
    const rotationIntensity = isActive ? 1.5 : 1.0;
    groupRef.current.rotation.y = Math.sin(t * 0.3) * 0.04 * rotationIntensity;
    groupRef.current.rotation.x = Math.sin(t * 0.4) * 0.02 * rotationIntensity;

    // Future: Apply headPose from Avatar Forcing here
    // if (headPose) {
    //   groupRef.current.rotation.x = headPose[0];
    //   groupRef.current.rotation.y = headPose[1];
    //   groupRef.current.rotation.z = headPose[2];
    // }
  });

  return <group ref={groupRef}>{children}</group>;
}

// -----------------------------------------------------------------------------
// Scene Content
// -----------------------------------------------------------------------------

interface AvatarSceneProps {
  isActive: boolean;
}

function AvatarScene({ isActive }: AvatarSceneProps) {
  return (
    <>
      {/* Golden ambient lighting to match Backbay aesthetic */}
      <ambientLight intensity={0.35} color="#f5e6c8" />

      {/* Primary key light - warm golden */}
      <directionalLight
        position={[2, 2, 4]}
        intensity={0.9}
        color="#d4a84b"
      />

      {/* Subtle fill light from below - cooler tone for depth */}
      <directionalLight
        position={[-1, -1, 2]}
        intensity={0.25}
        color="#8aa4c4"
      />

      {/* Rim light for silhouette separation */}
      <pointLight
        position={[0, 1, -2]}
        intensity={isActive ? 0.6 : 0.3}
        color="#f2c96b"
        distance={8}
        decay={2}
      />

      {/* Avatar with idle animation */}
      <IdleAnimationWrapper isActive={isActive}>
        <GlyphObject
          variant="sentinel"
          scale={1.4}
          position={[0, -0.1, 0]}
          state={isActive ? 'listening' : 'idle'}
        />
      </IdleAnimationWrapper>
    </>
  );
}

// -----------------------------------------------------------------------------
// Main Component
// -----------------------------------------------------------------------------

/**
 * AvatarRenderer - Renders a 3D avatar placeholder using the GlyphObject.
 *
 * Fills its parent container with a transparent Canvas.
 * Designed for a ~360px container (head/bust view).
 *
 * @example
 * <div style={{ width: 360, height: 360 }}>
 *   <AvatarRenderer isActive={isListening} />
 * </div>
 */
export const AvatarRenderer: React.FC<AvatarRendererProps> = ({
  isActive = false,
}) => {
  return (
    <Canvas
      camera={{
        position: [0, 0, 3.5],
        fov: 50,
        near: 0.1,
        far: 100,
      }}
      gl={{
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      }}
      style={{
        width: '100%',
        height: '100%',
        background: 'transparent',
      }}
      // Future: Add resize observer for responsive scaling
    >
      <AvatarScene isActive={isActive} />
    </Canvas>
  );
};

export default AvatarRenderer;
