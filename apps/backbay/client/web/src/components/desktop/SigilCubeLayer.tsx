'use client';

import { useState, useEffect, useCallback } from 'react';
import styled from 'styled-components';
import { SigilCubeWidget } from '@/components/apps/Baia/SigilCube';
import type { Sigil } from '@/lib/sigil/types';

interface SpawnedCube {
  id: string;
  sigil: Sigil;
  position: { x: number; y: number };
  spawnedAt: Date;
}

const Layer = styled.div`
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 100;

  > * {
    pointer-events: auto;
  }
`;

interface SigilActivatedEvent extends CustomEvent {
  detail: {
    sigil: Sigil;
    cubeId: string;
    exitPosition?: { x: number; y: number };
  };
}

export function SigilCubeLayer() {
  const [cubes, setCubes] = useState<SpawnedCube[]>([]);

  // Listen for sigil activation events
  useEffect(() => {
    const handleSigilActivated = (event: Event) => {
      const { sigil, cubeId, exitPosition } = (event as SigilActivatedEvent).detail;

      // Default spawn position if not provided
      const position = exitPosition || {
        x: Math.random() * (window.innerWidth - 200) + 50,
        y: Math.random() * (window.innerHeight - 300) + 50,
      };

      setCubes((prev) => [
        ...prev,
        {
          id: cubeId,
          sigil,
          position,
          spawnedAt: new Date(),
        },
      ]);
    };

    window.addEventListener('sigil-activated', handleSigilActivated);
    return () => window.removeEventListener('sigil-activated', handleSigilActivated);
  }, []);

  // Handle cube position updates
  const handleDragEnd = useCallback((cubeId: string, position: { x: number; y: number }) => {
    setCubes((prev) =>
      prev.map((cube) =>
        cube.id === cubeId ? { ...cube, position } : cube
      )
    );
  }, []);

  // Handle cube double-click (could open detail view)
  const handleDoubleClick = useCallback((cubeId: string) => {
    // TODO: Open sigil detail view or grimoire
    console.log('Cube double-clicked:', cubeId);
  }, []);

  // Handle cube context menu (could archive/dismiss)
  const handleContextMenu = useCallback((cubeId: string, e: React.MouseEvent) => {
    e.preventDefault();
    // For now, remove the cube on right-click
    setCubes((prev) => prev.filter((cube) => cube.id !== cubeId));
  }, []);

  if (cubes.length === 0) {
    return null;
  }

  return (
    <Layer>
      {cubes.map((cube) => (
        <SigilCubeWidget
          key={cube.id}
          sigil={cube.sigil}
          position={cube.position}
          onDragEnd={(pos) => handleDragEnd(cube.id, pos)}
          onDoubleClick={() => handleDoubleClick(cube.id)}
          onContextMenu={(e) => handleContextMenu(cube.id, e)}
        />
      ))}
    </Layer>
  );
}
