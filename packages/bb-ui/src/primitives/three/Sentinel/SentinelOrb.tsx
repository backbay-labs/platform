'use client';

/**
 * SentinelOrb
 *
 * The main orb component that can be dragged, thrown, and docked.
 */

import { Canvas } from '@react-three/fiber';
import { motion, useAnimation } from 'motion/react';
import React, { useEffect, useCallback } from 'react';

import { useSentinelStore } from './sentinelStore';
import { useSentinelDependencies } from './SentinelProvider';
import { useThrowPhysics } from './useThrowPhysics';

const DOCKED_SIZE = 38;
const SUMMONED_SIZE = 80;

export const SentinelOrb: React.FC = () => {
  const controls = useAnimation();
  const { GlyphRenderer } = useSentinelDependencies();

  const phase = useSentinelStore((s) => s.phase);
  const orbPosition = useSentinelStore((s) => s.orbPosition);
  const targetPosition = useSentinelStore((s) => s.targetPosition);
  const taskbarOrigin = useSentinelStore((s) => s.taskbarOrigin);
  const setPhase = useSentinelStore((s) => s.setPhase);
  const setOrbPosition = useSentinelStore((s) => s.setOrbPosition);
  const dockAt = useSentinelStore((s) => s.dockAt);

  // Throw physics handlers
  const handlePositionUpdate = useCallback(
    (pos: { x: number; y: number }) => {
      setOrbPosition(pos);
      controls.set({
        x: pos.x - SUMMONED_SIZE / 2,
        y: pos.y - SUMMONED_SIZE / 2,
      });
    },
    [controls, setOrbPosition]
  );

  const handleSettle = useCallback(
    (position: { edge: 'top' | 'left' | 'right'; percent: number }) => {
      setPhase('docked');
      dockAt(position);
    },
    [setPhase, dockAt]
  );

  const { isDragging, startDrag, onPointerMove, endDrag } = useThrowPhysics({
    onPositionUpdate: handlePositionUpdate,
    onSettle: handleSettle,
  });

  // Handle drag start - switch to throwing phase
  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (phase === 'open') {
        setPhase('throwing');
        startDrag(e);
      }
    },
    [phase, setPhase, startDrag]
  );

  // Derive current size based on phase
  const isDocked = phase === 'docked';
  const currentSize = isDocked ? DOCKED_SIZE : SUMMONED_SIZE;

  useEffect(() => {
    if (phase === 'summoning') {
      // Animate from current position to center
      controls
        .start({
          x: targetPosition.x - currentSize / 2,
          y: targetPosition.y - currentSize / 2,
          width: SUMMONED_SIZE,
          height: SUMMONED_SIZE,
          transition: {
            type: 'spring',
            stiffness: 200,
            damping: 25,
            mass: 1,
            duration: 0.6,
          },
        })
        .then(() => {
          setOrbPosition(targetPosition);
          setPhase('open');
        });
    } else if (phase === 'dismissing') {
      // Animate back to taskbar
      controls
        .start({
          x: taskbarOrigin.x - DOCKED_SIZE / 2,
          y: taskbarOrigin.y - DOCKED_SIZE / 2,
          width: DOCKED_SIZE,
          height: DOCKED_SIZE,
          transition: {
            type: 'spring',
            stiffness: 250,
            damping: 28,
            mass: 0.8,
            duration: 0.5,
          },
        })
        .then(() => {
          setOrbPosition(taskbarOrigin);
          setPhase('docked');
          dockAt('taskbar');
        });
    }
  }, [
    phase,
    targetPosition,
    taskbarOrigin,
    controls,
    setPhase,
    setOrbPosition,
    dockAt,
    currentSize,
  ]);

  // Set initial position
  useEffect(() => {
    if (phase === 'docked') {
      controls.set({
        x: taskbarOrigin.x - DOCKED_SIZE / 2,
        y: taskbarOrigin.y - DOCKED_SIZE / 2,
        width: DOCKED_SIZE,
        height: DOCKED_SIZE,
      });
    }
  }, [taskbarOrigin, phase, controls]);

  // Determine cursor based on state
  const cursor = isDragging ? 'grabbing' : phase === 'open' ? 'grab' : 'pointer';

  return (
    <motion.div
      animate={controls}
      initial={{
        x: orbPosition.x - currentSize / 2,
        y: orbPosition.y - currentSize / 2,
        width: currentSize,
        height: currentSize,
      }}
      style={{
        position: 'fixed',
        zIndex: 9999,
        borderRadius: '50%',
        border: '1px solid rgba(212, 168, 75, 0.3)',
        background:
          'linear-gradient(160deg, rgba(0, 0, 0, 0.6), rgba(8, 8, 10, 0.85))',
        overflow: 'hidden',
        cursor,
        boxShadow: '0 4px 24px rgba(0, 0, 0, 0.4)',
        touchAction: 'none',  // Prevent touch scrolling during drag
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <Canvas
        camera={{ position: [0, 0, 4], fov: 45 }}
        gl={{ alpha: true, antialias: true }}
        style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
      >
        <ambientLight intensity={0.4} />
        <directionalLight position={[2, 2, 3]} intensity={0.8} />
        {GlyphRenderer && <GlyphRenderer variant="sentinel" scale={0.85} />}
      </Canvas>
    </motion.div>
  );
};

export default SentinelOrb;
