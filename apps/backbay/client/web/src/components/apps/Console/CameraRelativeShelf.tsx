'use client';

/**
 * CameraRelativeShelf
 *
 * A wrapper component that positions its children relative to the camera.
 * This keeps the shelf fixed in the viewport as the camera moves, creating
 * a HUD-like effect for the cluster carousel at the bottom of the view.
 */

import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface CameraRelativeShelfProps {
  children: React.ReactNode;
  /** Horizontal offset from camera center (negative = left) */
  xOffset?: number;
  /** Vertical offset from camera center (negative = down) */
  yOffset?: number;
  /** Depth offset from camera (negative = into scene) */
  zOffset?: number;
}

export function CameraRelativeShelf({
  children,
  xOffset = 0,
  yOffset = -4,
  zOffset = -10
}: CameraRelativeShelfProps) {
  const groupRef = useRef<THREE.Group>(null);
  const { camera } = useThree();

  useFrame(() => {
    if (!groupRef.current) return;

    // Copy camera position and rotation
    groupRef.current.position.copy(camera.position);
    groupRef.current.quaternion.copy(camera.quaternion);

    // Apply offsets in camera's local space
    groupRef.current.translateX(xOffset);
    groupRef.current.translateY(yOffset);
    groupRef.current.translateZ(zOffset);
  });

  return <group ref={groupRef}>{children}</group>;
}
