'use client';

// Canon v2: The Skeleton Canvas
// A writing surface that breathes with intensity
// Aesthetic: Techno-gothic scriptorium — dark void with gold illumination

import { useState, useCallback, useEffect, useRef } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { useIntensity, type IntensityLevel } from './hooks/useIntensity';
import { SeedPlanter } from './SeedPlanter';
import { EntityMargin } from './EntityMargin';
import { AmbientMargin } from './AmbientMargin';
import { ConsecratePanel } from './ConsecratePanel';
import { WritingSurface } from './WritingSurface';
import { IntensityIndicator } from './IntensityIndicator';
import type { Seed, Entity } from './types';

interface SkeletonCanvasProps {
  seed: Seed | null;
  onSeedPlant: (seed: Seed) => void;
  onContentChange: (content: string) => void;
  initialContent?: string;
  projectId?: string | null;
  documentId?: string | null;
  onOpenWriterPanel?: () => void;
  onOpenAgentPanel?: () => void;
  onOpenCollaborationPanel?: () => void;
  onSelectionChange?: (anchor: { start: number; end: number; text: string } | null) => void;
}

// Subtle background noise texture
const noiseKeyframes = keyframes`
  0%, 100% { transform: translate(0, 0); }
  10% { transform: translate(-1%, -1%); }
  20% { transform: translate(1%, 1%); }
  30% { transform: translate(-1%, 1%); }
  40% { transform: translate(1%, -1%); }
  50% { transform: translate(-1%, 0%); }
  60% { transform: translate(1%, 0%); }
  70% { transform: translate(0%, 1%); }
  80% { transform: translate(0%, -1%); }
  90% { transform: translate(1%, 1%); }
`;

// Gentle glow pulse for ambient elements
const glowPulse = keyframes`
  0%, 100% { opacity: 0.3; }
  50% { opacity: 0.5; }
`;

// Emergence animation
const emerge = keyframes`
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

const Container = styled.div<{
  $intensity: IntensityLevel;
  $presence: number;
  $breathing: number;
  $hasSeed: boolean;
}>`
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: ${({ theme }) => theme.colors.bgVoid};
  overflow: hidden;

  /* Intensity-driven CSS variables */
  --intensity-presence: ${({ $presence }) => $presence};
  --intensity-breathing: ${({ $breathing }) => $breathing};
  --margin-opacity: ${({ $presence }) => 0.2 + $presence * 0.6};
  --ghost-opacity: ${({ $intensity }) =>
    $intensity === 'stuck' ? 0 :
    $intensity === 'heavy' ? 0.6 :
    $intensity === 'sustained' ? 0.4 :
    0.15};
  --skeleton-opacity: ${({ $presence }) => 0.05 + $presence * 0.1};
  --glow-intensity: ${({ $breathing }) => 0.3 + $breathing * 0.2};

  /* Noise texture overlay */
  &::before {
    content: '';
    position: absolute;
    inset: -50%;
    width: 200%;
    height: 200%;
    background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E");
    opacity: 0.015;
    pointer-events: none;
    animation: ${noiseKeyframes} 8s steps(10) infinite;
    z-index: 0;
  }

  /* Vignette effect */
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(
      ellipse at center,
      transparent 40%,
      ${({ theme }) => theme.colors.bgVoid}dd 100%
    );
    pointer-events: none;
    z-index: 1;
  }
`;

const Header = styled.div<{ $visible: boolean }>`
  position: relative;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  transform: translateY(${({ $visible }) => ($visible ? 0 : -8)}px);
  transition: all 0.4s ease;

  background: linear-gradient(
    180deg,
    ${({ theme }) => theme.colors.bgBase}ee 0%,
    ${({ theme }) => theme.colors.bgBase}cc 100%
  );
  backdrop-filter: blur(8px);
`;

const SeedIdentity = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const SeedIcon = styled.div`
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.gold}15;
  border: 1px solid ${({ theme }) => theme.colors.gold}44;
  border-radius: 4px;
  font-size: 14px;
`;

const SeedName = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
  letter-spacing: 0.02em;
`;

const SeedMeta = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.08em;
`;

const MainArea = styled.div`
  position: relative;
  z-index: 5;
  flex: 1;
  display: flex;
  overflow: hidden;
`;

// Skeletal grid lines that hint at structure
const SkeletonGrid = styled.div<{ $visible: boolean }>`
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 2;
  opacity: ${({ $visible }) => ($visible ? 'var(--skeleton-opacity)' : 0)};
  transition: opacity 0.5s ease;

  /* Vertical margin hints */
  &::before {
    content: '';
    position: absolute;
    left: 200px;
    top: 0;
    bottom: 0;
    width: 1px;
    background: linear-gradient(
      180deg,
      transparent 0%,
      ${({ theme }) => theme.colors.gold}44 20%,
      ${({ theme }) => theme.colors.gold}44 80%,
      transparent 100%
    );
  }

  &::after {
    content: '';
    position: absolute;
    right: 240px;
    top: 0;
    bottom: 0;
    width: 1px;
    background: linear-gradient(
      180deg,
      transparent 0%,
      ${({ theme }) => theme.colors.steel}44 20%,
      ${({ theme }) => theme.colors.steel}44 80%,
      transparent 100%
    );
  }
`;

// Horizontal baseline hints
const BaselineHints = styled.div<{ $visible: boolean }>`
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 2;
  opacity: ${({ $visible }) => ($visible ? 'var(--skeleton-opacity)' : 0)};
  transition: opacity 0.5s ease;

  /* Subtle horizontal lines every ~32px */
  background: repeating-linear-gradient(
    0deg,
    transparent 0px,
    transparent 31px,
    ${({ theme }) => theme.colors.borderSubtle}22 31px,
    ${({ theme }) => theme.colors.borderSubtle}22 32px
  );
`;

const Footer = styled.div<{ $visible: boolean }>`
  position: relative;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 20px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  transform: translateY(${({ $visible }) => ($visible ? 0 : 8)}px);
  transition: all 0.4s ease;

  background: linear-gradient(
    0deg,
    ${({ theme }) => theme.colors.bgBase}ee 0%,
    ${({ theme }) => theme.colors.bgBase}cc 100%
  );
  backdrop-filter: blur(8px);
`;

const FooterLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 24px;
`;

const FooterRight = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
`;

const Stat = styled.div<{ $highlight?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme, $highlight }) =>
    $highlight ? theme.colors.gold : theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;

  span {
    color: ${({ theme }) => theme.colors.textDim};
    margin-left: 4px;
  }
`;

const ModeIndicator = styled.button<{ $active?: boolean }>`
  padding: 4px 10px;
  background: ${({ theme, $active }) =>
    $active ? theme.colors.gold + '22' : 'transparent'};
  border: 1px solid ${({ theme, $active }) =>
    $active ? theme.colors.gold + '66' : theme.colors.borderSubtle};
  border-radius: 3px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 9px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme, $active }) =>
    $active ? theme.colors.gold : theme.colors.textMuted};
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold}88;
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const HeaderActions = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const HeaderButton = styled.button`
  padding: 6px 12px;
  border-radius: 4px;
  border: 1px solid ${({ theme }) => theme.colors.gold}33;
  background: transparent;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  transition: all 0.2s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const ConsecrateButton = styled.button`
  padding: 6px 12px;
  border-radius: 4px;
  border: 1px solid ${({ theme }) => theme.colors.gold}55;
  background: ${({ theme }) => theme.colors.gold}1a;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
  transition: all 0.2s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    background: ${({ theme }) => theme.colors.gold}2a;
  }
`;

// Corner ornaments for that manuscript feel
const CornerOrnament = styled.div<{ $position: 'tl' | 'tr' | 'bl' | 'br' }>`
  position: absolute;
  width: 32px;
  height: 32px;
  pointer-events: none;
  z-index: 3;
  opacity: calc(var(--glow-intensity) * 0.5);

  ${({ $position }) => {
    switch ($position) {
      case 'tl':
        return css`
          top: 8px;
          left: 8px;
          border-top: 1px solid ${({ theme }) => theme.colors.gold}44;
          border-left: 1px solid ${({ theme }) => theme.colors.gold}44;
        `;
      case 'tr':
        return css`
          top: 8px;
          right: 8px;
          border-top: 1px solid ${({ theme }) => theme.colors.gold}44;
          border-right: 1px solid ${({ theme }) => theme.colors.gold}44;
        `;
      case 'bl':
        return css`
          bottom: 8px;
          left: 8px;
          border-bottom: 1px solid ${({ theme }) => theme.colors.gold}44;
          border-left: 1px solid ${({ theme }) => theme.colors.gold}44;
        `;
      case 'br':
        return css`
          bottom: 8px;
          right: 8px;
          border-bottom: 1px solid ${({ theme }) => theme.colors.gold}44;
          border-right: 1px solid ${({ theme }) => theme.colors.gold}44;
        `;
    }
  }}

  &::before {
    content: '◆';
    position: absolute;
    font-size: 6px;
    color: ${({ theme }) => theme.colors.gold}66;

    ${({ $position }) => {
      switch ($position) {
        case 'tl':
          return css`
            top: -3px;
            left: -3px;
          `;
        case 'tr':
          return css`
            top: -3px;
            right: -3px;
          `;
        case 'bl':
          return css`
            bottom: -3px;
            left: -3px;
          `;
        case 'br':
          return css`
            bottom: -3px;
            right: -3px;
          `;
      }
    }}
  }
`;

export function SkeletonCanvas({
  seed,
  onSeedPlant,
  onContentChange,
  initialContent = '',
  projectId,
  documentId,
  onOpenWriterPanel,
  onOpenAgentPanel,
  onOpenCollaborationPanel,
  onSelectionChange,
}: SkeletonCanvasProps) {
  const [content, setContent] = useState(initialContent);
  const [mode, setMode] = useState<'write' | 'structure' | 'research'>('write');
  const [detectedEntities, setDetectedEntities] = useState<Entity[]>([]);
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [ghostCompletion, setGhostCompletion] = useState<string | null>(null);
  const [isConsecrateOpen, setIsConsecrateOpen] = useState(false);

  const { level, signals, presence, breathing, momentum } = useIntensity({
    content,
    isActive: !!seed,
    onIntensityChange: (newLevel) => {
      console.log('[Canon] Intensity changed:', newLevel);
    },
  });

  const hasSeed = !!seed;
  const wordCount = content.split(/\s+/).filter(Boolean).length;

  // Handle content changes
  const handleContentChange = useCallback((newContent: string) => {
    setContent(newContent);
    onContentChange(newContent);
  }, [onContentChange]);

  // Sync internal content when the source document changes
  useEffect(() => {
    if (initialContent === content) return;
    setContent(initialContent);
    setGhostCompletion(null);
    setSelectedEntityId(null);
  }, [initialContent, content]);

  // Extract entities from signals
  useEffect(() => {
    const entities: Entity[] = [];
    signals.entityMentions.forEach((count, name) => {
      if (count >= 2) {
        entities.push({
          id: `entity-${name.toLowerCase().replace(/\s+/g, '-')}`,
          type: 'character',
          name,
          description: '',
          attributes: {},
          first_appearance: null,
        });
      }
    });
    setDetectedEntities(entities);
  }, [signals.entityMentions]);

  // Mock ghost completion (would be AI-powered)
  useEffect(() => {
    if (level === 'sustained' && content.endsWith('. ')) {
      const timer = setTimeout(() => {
        setGhostCompletion('The morning light filtered through the blinds...');
      }, 800);
      return () => clearTimeout(timer);
    } else {
      setGhostCompletion(null);
    }
  }, [content, level]);

  if (!hasSeed) {
    return (
      <Container
        $intensity="light"
        $presence={0.3}
        $breathing={0.5}
        $hasSeed={false}
      >
        <CornerOrnament $position="tl" />
        <CornerOrnament $position="tr" />
        <CornerOrnament $position="bl" />
        <CornerOrnament $position="br" />
        <SeedPlanter onSeedPlant={onSeedPlant} />
      </Container>
    );
  }

  return (
    <Container
      $intensity={level}
      $presence={presence}
      $breathing={breathing}
      $hasSeed={true}
    >
      <CornerOrnament $position="tl" />
      <CornerOrnament $position="tr" />
      <CornerOrnament $position="bl" />
      <CornerOrnament $position="br" />

      <SkeletonGrid $visible={level !== 'heavy'} />
      <BaselineHints $visible={mode === 'write' && level !== 'heavy'} />

      <Header $visible={true}>
        <SeedIdentity>
          <SeedIcon>◆</SeedIcon>
          <div>
            <SeedName>{seed.name}</SeedName>
            <SeedMeta>{seed.structure?.format || 'Freeform'}</SeedMeta>
          </div>
        </SeedIdentity>

        <HeaderActions>
          <IntensityIndicator level={level} breathing={breathing} momentum={momentum} />
          {onOpenWriterPanel && (
            <HeaderButton type="button" onClick={onOpenWriterPanel}>
              Tools
            </HeaderButton>
          )}
          {onOpenAgentPanel && (
            <HeaderButton type="button" onClick={onOpenAgentPanel}>
              Agents
            </HeaderButton>
          )}
          {onOpenCollaborationPanel && (
            <HeaderButton type="button" onClick={onOpenCollaborationPanel}>
              Collab
            </HeaderButton>
          )}
          <ConsecrateButton type="button" onClick={() => setIsConsecrateOpen(true)}>
            Consecrate
          </ConsecrateButton>
        </HeaderActions>
      </Header>

      <MainArea>
        <EntityMargin
          entities={detectedEntities}
          selectedEntityId={selectedEntityId}
          onSelectEntity={setSelectedEntityId}
          intensity={level}
          presence={presence}
        />

        <WritingSurface
          content={content}
          onChange={handleContentChange}
          ghostCompletion={ghostCompletion}
          onAcceptGhost={() => {
            if (ghostCompletion) {
              handleContentChange(content + ghostCompletion);
              setGhostCompletion(null);
            }
          }}
          onDismissGhost={() => setGhostCompletion(null)}
          intensity={level}
          breathing={breathing}
          onSelectionChange={onSelectionChange}
        />

        <AmbientMargin
          intensity={level}
          presence={presence}
          breathing={breathing}
          isStuck={level === 'stuck'}
        />
      </MainArea>

      <Footer $visible={true}>
        <FooterLeft>
          <Stat>
            {wordCount} <span>words</span>
          </Stat>
          <Stat>
            {detectedEntities.length} <span>entities</span>
          </Stat>
          {signals.sessionWordCount > 0 && (
            <Stat $highlight>
              +{signals.sessionWordCount} <span>session</span>
            </Stat>
          )}
        </FooterLeft>

        <FooterRight>
          {(['write', 'structure', 'research'] as const).map((m) => (
            <ModeIndicator
              key={m}
              $active={mode === m}
              onClick={() => setMode(m)}
            >
              {m}
            </ModeIndicator>
          ))}
        </FooterRight>
      </Footer>

      <ConsecratePanel
        open={isConsecrateOpen}
        onClose={() => setIsConsecrateOpen(false)}
        projectId={projectId}
        documentId={documentId}
        seedName={seed.name}
        content={content}
      />
    </Container>
  );
}
