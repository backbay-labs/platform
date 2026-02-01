'use client';

import { useState, useCallback, Suspense, useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { PerspectiveCamera } from '@react-three/drei';
import styled, { keyframes } from 'styled-components';
import { SigilCube } from './SigilCube';
import type { Sigil } from '@/lib/sigil/types';
import { PALETTE_COLORS, RARITY_CONFIG } from '@/lib/sigil/types';

interface SigilCubeWidgetProps {
  sigil: Sigil;
  position: { x: number; y: number };
  onDragEnd?: (position: { x: number; y: number }) => void;
  onDoubleClick?: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
}

const spawnIn = keyframes`
  0% {
    transform: scale(0) rotate(-180deg);
    opacity: 0;
  }
  50% {
    transform: scale(1.2) rotate(10deg);
    opacity: 1;
  }
  100% {
    transform: scale(1) rotate(0deg);
    opacity: 1;
  }
`;

const glowPulse = keyframes`
  0%, 100% {
    box-shadow: 0 0 10px var(--glow-color), 0 0 20px var(--glow-color);
  }
  50% {
    box-shadow: 0 0 20px var(--glow-color), 0 0 40px var(--glow-color);
  }
`;

const Container = styled.div<{
  $x: number;
  $y: number;
  $glowColor: string;
  $isDragging: boolean;
}>`
  --glow-color: ${props => props.$glowColor};
  position: absolute;
  left: ${props => props.$x}px;
  top: ${props => props.$y}px;
  width: 120px;
  height: 140px;
  cursor: ${props => props.$isDragging ? 'grabbing' : 'grab'};
  animation: ${spawnIn} 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
  user-select: none;

  &:hover {
    animation: ${glowPulse} 2s ease-in-out infinite;
  }
`;

const CanvasWrapper = styled.div`
  width: 100%;
  height: 100px;
  border-radius: 8px;
  overflow: hidden;
  background: radial-gradient(ellipse at center, #0a0a1a 0%, transparent 100%);
`;

const Label = styled.div<{ $color: string }>`
  text-align: center;
  padding: 4px 0;
  font-family: ${({ theme }) => theme?.fonts?.mono ?? 'monospace'};
  font-size: 9px;
  color: ${props => props.$color};
  text-shadow: 0 0 6px ${props => props.$color}66;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const RarityTag = styled.span<{ $color: string }>`
  display: inline-block;
  font-size: 7px;
  letter-spacing: 0.1em;
  color: ${props => props.$color};
  opacity: 0.8;
`;

export function SigilCubeWidget({
  sigil,
  position,
  onDragEnd,
  onDoubleClick,
  onContextMenu,
}: SigilCubeWidgetProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [currentPos, setCurrentPos] = useState(position);
  const [isHovered, setIsHovered] = useState(false);

  const colors = PALETTE_COLORS[sigil.palette];
  const rarityConfig = RARITY_CONFIG[sigil.rarity];

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return; // Only left click
    e.preventDefault();
    setIsDragging(true);
    setDragOffset({
      x: e.clientX - currentPos.x,
      y: e.clientY - currentPos.y,
    });
  }, [currentPos]);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isDragging) return;
    setCurrentPos({
      x: e.clientX - dragOffset.x,
      y: e.clientY - dragOffset.y,
    });
  }, [isDragging, dragOffset]);

  const handleMouseUp = useCallback(() => {
    if (isDragging) {
      setIsDragging(false);
      onDragEnd?.(currentPos);
    }
  }, [isDragging, currentPos, onDragEnd]);

  useEffect(() => {
    if (!isDragging) return;
    if (typeof window === 'undefined') return;

    const handleGlobalMove = (e: MouseEvent) => handleMouseMove(e);
    const handleGlobalUp = () => handleMouseUp();

    window.addEventListener('mousemove', handleGlobalMove);
    window.addEventListener('mouseup', handleGlobalUp);

    return () => {
      window.removeEventListener('mousemove', handleGlobalMove);
      window.removeEventListener('mouseup', handleGlobalUp);
    };
  }, [isDragging, handleMouseMove, handleMouseUp]);

  useEffect(() => {
    if (!isDragging) {
      setCurrentPos(position);
    }
  }, [position, isDragging]);

  return (
    <Container
      $x={currentPos.x}
      $y={currentPos.y}
      $glowColor={colors.glow}
      $isDragging={isDragging}
      onMouseDown={handleMouseDown}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
    >
      <CanvasWrapper>
        <Canvas dpr={[1, 1.5]} gl={{ antialias: true, alpha: true }}>
          <PerspectiveCamera makeDefault position={[0, 0, 3.5]} fov={45} />
          <Suspense fallback={null}>
            <ambientLight intensity={0.4} />
            <pointLight position={[3, 3, 3]} intensity={0.5} color="#00f0ff" />
            <SigilCube
              sigil={sigil}
              isHovered={isHovered}
              showLabel={false}
              scale={0.7}
            />
          </Suspense>
        </Canvas>
      </CanvasWrapper>

      <Label $color={colors.primary}>
        {sigil.intention.slice(0, 16)}
        {sigil.intention.length > 16 ? '...' : ''}
      </Label>
      <div style={{ textAlign: 'center' }}>
        <RarityTag $color={rarityConfig.color}>
          {rarityConfig.label}
        </RarityTag>
      </div>
    </Container>
  );
}
