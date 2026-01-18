'use client';

import { Canvas } from '@react-three/fiber';
import React, { useCallback, useState } from 'react';
import * as THREE from 'three';
import styled from 'styled-components';

import type { GraphNodeId } from '@/components/three/graph/types';

import { GraphLensScene } from './GraphLensScene';
import { GLYPH_DIALOGUES, type GraphLensMode, type GraphLensProps } from './types';

const Container = styled.div`
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 520px;
  border-radius: 16px;
  border: 1px solid rgba(212, 168, 75, 0.18);
  background: radial-gradient(circle at 20% 20%, rgba(212, 168, 75, 0.08), transparent 55%),
    radial-gradient(circle at 80% 10%, rgba(107, 140, 190, 0.08), transparent 50%),
    linear-gradient(160deg, #040405, #09080c 55%, #07060a 100%);
  overflow: hidden;
`;

const Overlay = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;
`;

const TopBar = styled.div`
  position: absolute;
  top: 16px;
  left: 16px;
  display: flex;
  align-items: center;
  gap: 12px;
`;

const InfoPill = styled.div`
  padding: 6px 10px;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(8px);
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.18em;
  color: rgba(255, 255, 255, 0.5);
`;

const InfoValue = styled.span`
  margin-left: 8px;
  font-size: 12px;
  text-transform: none;
  letter-spacing: 0.08em;
  color: var(--gold);
`;

const BottomStack = styled.div`
  position: absolute;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  width: min(540px, 92%);
  padding: 0 12px;
`;

const DialoguePill = styled.div`
  padding: 10px 18px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.75);
  border: 1px solid rgba(212, 168, 75, 0.25);
  backdrop-filter: blur(12px);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.4);
  font-family: var(--font-mono);
  font-size: 12px;
  color: rgba(212, 168, 75, 0.85);
`;

const CtaRow = styled.div`
  display: flex;
  gap: 10px;
  pointer-events: auto;
`;

const CtaButton = styled.button<{ $variant?: 'gold' | 'crimson' | 'ghost' }>`
  padding: 8px 14px;
  border-radius: 10px;
  font-family: var(--font-body);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  transition: all 0.2s ease;

  ${({ $variant }) => {
    if ($variant === 'crimson') {
      return `
        background: rgba(220, 20, 60, 0.2);
        border: 1px solid rgba(220, 20, 60, 0.4);
        color: rgba(220, 20, 60, 0.9);
      `;
    }
    if ($variant === 'ghost') {
      return `
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.12);
        color: rgba(255, 255, 255, 0.6);
      `;
    }
    return `
      background: rgba(212, 168, 75, 0.2);
      border: 1px solid rgba(212, 168, 75, 0.4);
      color: rgba(212, 168, 75, 0.95);
    `;
  }}

  &:hover {
    transform: translateY(-1px);
    filter: brightness(1.1);
  }
`;

const StatusRow = styled.div`
  display: flex;
  gap: 12px;
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.16em;
  color: rgba(255, 255, 255, 0.35);
`;

export const GraphLens: React.FC<GraphLensProps> = ({
  graph,
  mode: initialMode = 'overview',
  focusNodeId: initialFocusNodeId,
  goalNodeId,
  routeNodeIds = [],
  highImpactNodeIds = [],
  distractionNodeIds = [],
  layout = 'fibonacci',
  className,
  onFocusChange,
  onModeChange,
  onPlanRequest,
  onLeaksRequest,
  onNodeDoubleClick,
}) => {
  const [internalMode, setInternalMode] = useState<GraphLensMode>(initialMode);
  const [internalFocusNodeId, setInternalFocusNodeId] = useState<GraphNodeId | undefined>(
    initialFocusNodeId
  );

  const mode = initialMode ?? internalMode;
  const focusNodeId = initialFocusNodeId ?? internalFocusNodeId;

  const handleFocusChange = useCallback(
    (nodeId: GraphNodeId | null) => {
      setInternalFocusNodeId(nodeId ?? undefined);
      onFocusChange?.(nodeId);
    },
    [onFocusChange]
  );

  const handleModeChange = useCallback(
    (newMode: GraphLensMode) => {
      setInternalMode(newMode);
      onModeChange?.(newMode);
    },
    [onModeChange]
  );

  const handlePlanThis = useCallback(() => {
    if (focusNodeId) {
      onPlanRequest?.({
        focusNodeId,
        goalNodeId,
      });
    }
  }, [focusNodeId, goalNodeId, onPlanRequest]);

  const handleShowLeaks = useCallback(() => {
    onLeaksRequest?.(distractionNodeIds);
  }, [distractionNodeIds, onLeaksRequest]);

  const dialogue = GLYPH_DIALOGUES[mode];
  const focusNode = graph.nodes.find((n) => n.id === focusNodeId);

  return (
    <Container className={className}>
      <Canvas
        camera={{ position: [0, 5, 15], fov: 45 }}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 0.9,
        }}
      >
        <GraphLensScene
          graph={graph}
          mode={mode}
          focusNodeId={focusNodeId}
          goalNodeId={goalNodeId}
          routeNodeIds={routeNodeIds}
          highImpactNodeIds={highImpactNodeIds}
          distractionNodeIds={distractionNodeIds}
          layout={layout}
          onFocusChange={handleFocusChange}
          onModeChange={handleModeChange}
          onNodeDoubleClick={onNodeDoubleClick}
        />
      </Canvas>

      <Overlay>
        <TopBar>
          <InfoPill>
            Mode
            <InfoValue>{mode}</InfoValue>
          </InfoPill>

          {focusNode && (
            <InfoPill>
              Focus
              <InfoValue>{focusNode.label}</InfoValue>
            </InfoPill>
          )}
        </TopBar>

        <BottomStack>
          <DialoguePill>"{dialogue}"</DialoguePill>

          <CtaRow>
            {mode !== 'overview' && focusNodeId && (
              <CtaButton onClick={handlePlanThis} $variant="gold">
                Plan this
              </CtaButton>
            )}

            {mode === 'attentionLeaks' && distractionNodeIds.length > 0 && (
              <CtaButton onClick={handleShowLeaks} $variant="crimson">
                Prune distractions
              </CtaButton>
            )}

            {mode !== 'overview' && (
              <CtaButton onClick={() => handleModeChange('overview')} $variant="ghost">
                Zoom out
              </CtaButton>
            )}
          </CtaRow>

          <StatusRow>
            <span>
              {graph.nodes.length} nodes / {graph.edges.length} edges
            </span>
            {mode === 'attentionLeaks' && (
              <span style={{ color: 'rgba(220, 20, 60, 0.7)' }}>
                {distractionNodeIds.length} leaks detected
              </span>
            )}
          </StatusRow>
        </BottomStack>
      </Overlay>
    </Container>
  );
};

export default GraphLens;
