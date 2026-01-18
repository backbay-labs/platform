'use client';

// Canon v2: Seed Planter
// The first-load experience — plant a seed to begin
// A reverent, atmospheric invitation to create

import { useState, useCallback, useRef } from 'react';
import styled, { keyframes, css } from 'styled-components';
import type { Seed } from './types';

interface SeedPlanterProps {
  onSeedPlant: (seed: Seed) => void;
}

// Gentle floating animation
const float = keyframes`
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-6px); }
`;

// Subtle pulse for the seed icon
const seedPulse = keyframes`
  0%, 100% {
    box-shadow: 0 0 20px rgba(212, 168, 75, 0.1);
    border-color: rgba(212, 168, 75, 0.3);
  }
  50% {
    box-shadow: 0 0 40px rgba(212, 168, 75, 0.2);
    border-color: rgba(212, 168, 75, 0.5);
  }
`;

// Shimmer effect for hints
const shimmer = keyframes`
  0% { opacity: 0.3; transform: translateX(-100%); }
  50% { opacity: 0.6; }
  100% { opacity: 0.3; transform: translateX(100%); }
`;

// Appear animation
const appear = keyframes`
  from {
    opacity: 0;
    transform: translateY(20px) scale(0.95);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
`;

const Container = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 48px;
  position: relative;
  z-index: 10;
`;

const PlantingArea = styled.div<{ $isDragOver: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
  padding: 48px 64px;
  border: 1px dashed ${({ theme, $isDragOver }) =>
    $isDragOver ? theme.colors.gold : theme.colors.borderSubtle};
  border-radius: 8px;
  background: ${({ theme, $isDragOver }) =>
    $isDragOver
      ? theme.colors.gold + '08'
      : `linear-gradient(180deg, ${theme.colors.bgBase}44 0%, transparent 100%)`};
  transition: all 0.3s ease;
  animation: ${appear} 0.6s ease-out;

  ${({ $isDragOver }) =>
    $isDragOver &&
    css`
      transform: scale(1.02);
      box-shadow: 0 0 60px ${({ theme }) => theme.colors.gold}22;
    `}
`;

const SeedIconContainer = styled.div`
  position: relative;
  animation: ${float} 4s ease-in-out infinite;
`;

const SeedIcon = styled.div`
  width: 80px;
  height: 80px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 2px solid ${({ theme }) => theme.colors.gold}44;
  border-radius: 12px;
  font-size: 32px;
  color: ${({ theme }) => theme.colors.gold};
  animation: ${seedPulse} 3s ease-in-out infinite;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.gold}15;
    border-color: ${({ theme }) => theme.colors.gold}88;
    transform: scale(1.05);
  }

  &:active {
    transform: scale(0.98);
  }
`;

// Orbital rotation animation
const orbitRotate = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

// Orbital decorative elements
const Orbit = styled.div<{ $delay: number; $size: number }>`
  position: absolute;
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  border: 1px solid ${({ theme }) => theme.colors.gold}11;
  border-radius: 50%;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
  animation: ${orbitRotate} ${({ $delay }) => 10 + $delay * 5}s linear infinite;
  animation-delay: ${({ $delay }) => $delay}s;

  &::before {
    content: '·';
    position: absolute;
    top: 0;
    left: 50%;
    transform: translateX(-50%);
    font-size: 8px;
    color: ${({ theme }) => theme.colors.gold}44;
  }
`;

const Title = styled.h2`
  font-family: ${({ theme }) => theme.fonts.displayOrnate};
  font-size: ${({ theme }) => theme.fontSizes.xl};
  font-weight: ${({ theme }) => theme.fontWeights.normal};
  color: ${({ theme }) => theme.colors.textBase};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  margin: 0;
  text-align: center;
`;

const Subtitle = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0;
  text-align: center;
  max-width: 300px;
  line-height: 1.6;
`;

const Actions = styled.div`
  display: flex;
  gap: 12px;
  margin-top: 8px;
`;

const ActionButton = styled.button<{ $primary?: boolean }>`
  padding: 10px 20px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  background: ${({ theme, $primary }) =>
    $primary ? theme.colors.gold : 'transparent'};
  color: ${({ theme, $primary }) =>
    $primary ? theme.colors.bgVoid : theme.colors.textDim};
  border: 1px solid ${({ theme, $primary }) =>
    $primary ? theme.colors.gold : theme.colors.borderMid};
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: ${({ theme, $primary }) =>
      $primary ? theme.colors.gold : theme.colors.gold + '15'};
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme, $primary }) =>
      $primary ? theme.colors.bgVoid : theme.colors.gold};
    box-shadow: ${({ $primary, theme }) =>
      $primary ? theme.shadows.goldGlow : 'none'};
  }
`;

const Divider = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  width: 100%;
  margin: 8px 0;

  &::before,
  &::after {
    content: '';
    flex: 1;
    height: 1px;
    background: linear-gradient(
      90deg,
      transparent,
      ${({ theme }) => theme.colors.borderSubtle},
      transparent
    );
  }

  span {
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: 9px;
    color: ${({ theme }) => theme.colors.textMuted};
    text-transform: uppercase;
    letter-spacing: 0.1em;
  }
`;

const HintContainer = styled.div`
  display: flex;
  gap: 32px;
  margin-top: 24px;
  animation: ${appear} 0.6s ease-out 0.3s backwards;
`;

const Hint = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  opacity: 0.5;
  transition: opacity 0.2s ease;
  cursor: pointer;

  &:hover {
    opacity: 1;
  }
`;

const HintIcon = styled.div`
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 6px;
  font-size: 16px;
  color: ${({ theme }) => theme.colors.textDim};
  transition: all 0.2s ease;

  ${Hint}:hover & {
    border-color: ${({ theme }) => theme.colors.gold}66;
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const HintLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const EmptyStartButton = styled.button`
  padding: 6px 12px;
  background: transparent;
  border: 1px dashed ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 4px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.textDim};
    border-style: solid;
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

export function SeedPlanter({ onSeedPlant }: SeedPlanterProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const createEmptySeed = useCallback((): Seed => ({
    id: `seed-${Date.now().toString(36)}`,
    name: 'Untitled',
    workspace_id: 'ws-demo',
    core: {
      thesis: '',
      questions: [],
      constraints: [],
    },
    context: {
      entities: [],
      fragments: [],
      references: [],
      relationships: [],
    },
    structure: {
      format: 'manuscript',
      outline: [],
      sections: [],
      pacing: 'balanced',
    },
    vibe: {
      palette: {
        primary: '#d4a84b',
        secondary: '#4a6fa5',
        accent: '#dc143c',
        mood: 'dark',
      },
      typography: {
        display: 'Cinzel',
        body: 'Rajdhani',
        mono: 'JetBrains Mono',
      },
      ambient: {
        density: 'sparse',
      },
    },
    creator_id: 'user-demo',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    forked_from: null,
    lineage: [],
    visibility: 'private',
    license: { type: 'all_rights_reserved' },
    price: null,
    fork_count: 0,
    star_count: 0,
  }), []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    // TODO: Handle dropped seed/sigil files
    console.log('[SeedPlanter] Dropped:', e.dataTransfer.files);
  }, []);

  const handleStartEmpty = useCallback(() => {
    onSeedPlant(createEmptySeed());
  }, [createEmptySeed, onSeedPlant]);

  const handleBrowseSeeds = useCallback(() => {
    // TODO: Open seed marketplace
    console.log('[SeedPlanter] Browse marketplace');
  }, []);

  const handleImportSigil = useCallback(() => {
    // TODO: Import from Baia
    console.log('[SeedPlanter] Import sigil');
  }, []);

  return (
    <Container>
      <PlantingArea
        $isDragOver={isDragOver}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <SeedIconContainer>
          <Orbit $delay={0} $size={120} />
          <Orbit $delay={2} $size={160} />
          <Orbit $delay={4} $size={200} />
          <SeedIcon onClick={handleStartEmpty}>◆</SeedIcon>
        </SeedIconContainer>

        <Title>Plant a Seed</Title>
        <Subtitle>
          Drop a seed file, import a sigil from Baia, or start with an empty canvas
        </Subtitle>

        <Actions>
          <ActionButton onClick={handleBrowseSeeds}>
            Browse Seeds
          </ActionButton>
          <ActionButton $primary onClick={handleStartEmpty}>
            Start Empty
          </ActionButton>
        </Actions>

        <Divider>
          <span>or</span>
        </Divider>

        <EmptyStartButton onClick={handleImportSigil}>
          Import sigil from Baia →
        </EmptyStartButton>
      </PlantingArea>

      <HintContainer>
        <Hint onClick={handleBrowseSeeds}>
          <HintIcon>⬡</HintIcon>
          <HintLabel>Marketplace</HintLabel>
        </Hint>
        <Hint onClick={handleImportSigil}>
          <HintIcon>◈</HintIcon>
          <HintLabel>From Sigil</HintLabel>
        </Hint>
        <Hint>
          <HintIcon>⟁</HintIcon>
          <HintLabel>Templates</HintLabel>
        </Hint>
        <Hint>
          <HintIcon>↻</HintIcon>
          <HintLabel>Recent</HintLabel>
        </Hint>
      </HintContainer>

      <input
        ref={fileInputRef}
        type="file"
        accept=".seed,.json"
        style={{ display: 'none' }}
      />
    </Container>
  );
}
