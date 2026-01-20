'use client';

import React, { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useDrag } from '@use-gesture/react';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type CameraControlsType from 'camera-controls';

import { useNexusStore } from '@/state/nexusStore';

interface DragMemo {
  plane: THREE.Plane;
  offset: THREE.Vector3;
  start: THREE.Vector3;
  y: number;
  isTransformDrag: boolean;
}

export function DraggableNexusItem({
  itemId,
  position,
  enabled,
  controlsRef,
  children,
}: {
  itemId: string;
  position: { x: number; y: number; z: number } | undefined;
  enabled: boolean;
  controlsRef?: React.MutableRefObject<CameraControlsType | null>;
  children: ReactNode;
}) {
  const updateItemPosition = useNexusStore((s) => s.updateItemPosition);

  const scratchIntersection = useRef(new THREE.Vector3());
  const scratchNext = useRef(new THREE.Vector3());
  const disabledControls = useRef<{
    controls: CameraControlsType;
    prevEnabled: boolean;
  } | null>(null);

  const restoreControls = () => {
    if (!disabledControls.current) return;
    disabledControls.current.controls.enabled = disabledControls.current.prevEnabled;
    disabledControls.current = null;
  };

  useEffect(() => {
    return () => {
      restoreControls();
    };
  }, []);

  useEffect(() => {
    if (!enabled) restoreControls();
  }, [enabled]);

  const bind = useDrag(
    ({ first, last, active, event, memo }) => {
      if (!enabled) return memo;
      const e = event as unknown as ThreeEvent<PointerEvent>;
      const isTransformDrag = memo?.isTransformDrag ?? (e.metaKey || e.ctrlKey);
      if (first && !isTransformDrag) return memo;

      if (first && isTransformDrag) {
        const controls = controlsRef?.current;
        if (controls && !disabledControls.current) {
          disabledControls.current = { controls, prevEnabled: controls.enabled };
          controls.enabled = false;
        }
      }

      if (last) restoreControls();
      if (!isTransformDrag) return memo;

      if (e.stopPropagation) e.stopPropagation();

      const intersection = scratchIntersection.current;
      const next = scratchNext.current;

      const nextMemo: DragMemo =
        memo ||
        ({
          plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -(position?.y ?? 0)),
          offset: new THREE.Vector3(),
          start: new THREE.Vector3(position?.x ?? 0, position?.y ?? 0, position?.z ?? 0),
          y: position?.y ?? 0,
          isTransformDrag,
        } satisfies DragMemo);

      if (!active) return nextMemo;
      if (!e.ray.intersectPlane(nextMemo.plane, intersection)) return nextMemo;

      if (first) {
        nextMemo.offset.copy(intersection).sub(nextMemo.start);
      }

      next.copy(intersection).sub(nextMemo.offset);
      next.y = nextMemo.y;

      updateItemPosition(itemId, { x: next.x, y: next.y, z: next.z });
      return nextMemo;
    },
    {
      enabled,
      filterTaps: true,
      tapsThreshold: 4,
      pointer: { buttons: 1 },
    }
  );

  if (!enabled) return <>{children}</>;
  return <group {...bind()}>{children}</group>;
}

export default DraggableNexusItem;
