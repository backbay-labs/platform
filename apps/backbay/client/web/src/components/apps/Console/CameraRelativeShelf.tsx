'use client';

/**
 * CameraRelativeShelf
 *
 * A wrapper component that positions its children relative to the camera.
 * This keeps the shelf fixed in the viewport as the camera moves, creating
 * a HUD-like effect for the cluster carousel at the bottom of the view.
 */

import type { ReactNode } from 'react';
import { createPortal, useThree } from '@react-three/fiber';

interface CameraRelativeShelfProps {
  children: ReactNode;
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
  const { camera } = useThree();

  return createPortal(
    <group position={[xOffset, yOffset, zOffset]}>
      {children}
    </group>,
    camera
  );
}
