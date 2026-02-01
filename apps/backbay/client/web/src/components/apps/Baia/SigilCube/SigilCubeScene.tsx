'use client';

import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Stars, PerspectiveCamera } from '@react-three/drei';
import styled from 'styled-components';
import { SigilCube } from './SigilCube';
import type { Sigil } from '@/lib/sigil/types';

interface SigilCubeSceneProps {
  sigil: Sigil;
  className?: string;
  interactive?: boolean;
  showStars?: boolean;
  autoRotate?: boolean;
  onClick?: () => void;
}

const Container = styled.div`
  width: 100%;
  height: 100%;
  min-height: 200px;
  background: radial-gradient(ellipse at center, #0a0a1a 0%, #010100 100%);
`;

export function SigilCubeScene({
  sigil,
  className,
  interactive = true,
  showStars = true,
  autoRotate = false,
  onClick,
}: SigilCubeSceneProps) {
  return (
    <Container className={className}>
      <Canvas dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
        <PerspectiveCamera makeDefault position={[0, 0, 4]} fov={45} />

        <Suspense fallback={null}>
          {showStars && (
            <Stars
              radius={50}
              depth={30}
              count={1000}
              factor={2}
              saturation={0}
              fade
              speed={0.3}
            />
          )}

          <ambientLight intensity={0.3} />
          <pointLight position={[5, 5, 5]} intensity={0.6} color="#00f0ff" />
          <pointLight position={[-5, -5, -5]} intensity={0.4} color="#f000ff" />

          <SigilCube sigil={sigil} onClick={onClick} />

          {interactive && (
            <OrbitControls
              enableZoom={true}
              enablePan={false}
              minDistance={2.5}
              maxDistance={8}
              autoRotate={autoRotate}
              autoRotateSpeed={0.5}
            />
          )}
        </Suspense>
      </Canvas>
    </Container>
  );
}
