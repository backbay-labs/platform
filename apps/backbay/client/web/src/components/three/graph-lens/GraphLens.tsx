'use client';

import { Canvas } from '@react-three/fiber';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import styled from 'styled-components';

import type { GraphNodeId } from '@/components/three/graph/types';
import { getLaneKey, LANE_KEYS, LANE_LABELS, type LaneKey } from '@/components/three/graph/utils';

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
  right: 16px;
  display: flex;
  align-items: center;
  gap: 12px;
`;

const BreadcrumbRow = styled.div`
  position: absolute;
  top: 56px;
  left: 16px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  pointer-events: auto;
  z-index: 3;
`;

const BreadcrumbButton = styled.button`
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.12);
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgba(255, 255, 255, 0.6);

  &:hover {
    border-color: rgba(212, 168, 75, 0.4);
    color: rgba(212, 168, 75, 0.9);
  }

  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
`;

const IsolationPill = styled.button`
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(212, 168, 75, 0.16);
  border: 1px solid rgba(212, 168, 75, 0.4);
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: rgba(212, 168, 75, 0.9);

  &:hover {
    filter: brightness(1.1);
  }
`;

const LaneHeaderRow = styled.div`
  position: absolute;
  top: 86px;
  left: 0;
  right: 0;
  height: 32px;
  pointer-events: auto;
  z-index: 2;
`;

const LaneHeaderCell = styled.button<{
  $tone: 'gold' | 'steel' | 'crimson' | 'muted';
  $active?: boolean;
}>`
  position: absolute;
  top: 0;
  overflow: visible;
  padding: 6px 10px;
  border-radius: 999px;
  pointer-events: auto;
  border: 1px solid
    ${({ $tone }) =>
      $tone === 'gold'
        ? 'rgba(212, 168, 75, 0.45)'
        : $tone === 'steel'
          ? 'rgba(107, 140, 190, 0.45)'
          : $tone === 'crimson'
            ? 'rgba(220, 20, 60, 0.45)'
            : 'rgba(255, 255, 255, 0.2)'};
  background: ${({ $tone }) =>
    $tone === 'gold'
      ? 'rgba(212, 168, 75, 0.12)'
      : $tone === 'steel'
        ? 'rgba(107, 140, 190, 0.12)'
        : $tone === 'crimson'
          ? 'rgba(220, 20, 60, 0.12)'
          : 'rgba(255, 255, 255, 0.06)'};
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  text-align: center;
  color: ${({ $tone }) =>
    $tone === 'gold'
      ? 'rgba(212, 168, 75, 0.95)'
      : $tone === 'steel'
        ? 'rgba(107, 140, 190, 0.95)'
        : $tone === 'crimson'
        ? 'rgba(220, 20, 60, 0.9)'
        : 'rgba(255, 255, 255, 0.6)'};
  box-shadow: ${({ $active }) =>
    $active ? '0 0 16px rgba(212, 168, 75, 0.18)' : 'none'};

  &:hover {
    filter: brightness(1.15);
  }

  &:hover [data-lane-tooltip='true'] {
    opacity: 1;
    transform: translate(-50%, 0);
  }
`;

const LaneTooltip = styled.div`
  position: absolute;
  top: 36px;
  left: 50%;
  transform: translate(-50%, -4px);
  padding: 6px 10px;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.75);
  border: 1px solid rgba(255, 255, 255, 0.12);
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: rgba(255, 255, 255, 0.7);
  white-space: nowrap;
  opacity: 0;
  z-index: 2;
  pointer-events: none;
  transition: opacity 0.15s ease, transform 0.15s ease;
`;

const LaneCount = styled.span`
  margin-left: 6px;
  font-size: 8px;
  letter-spacing: 0.18em;
  color: rgba(255, 255, 255, 0.45);
`;

const ControlRow = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  margin-left: auto;
  pointer-events: auto;
`;

const CompassWrap = styled.div`
  width: 40px;
  height: 40px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: radial-gradient(circle at 30% 30%, rgba(212, 168, 75, 0.12), transparent 60%),
    rgba(0, 0, 0, 0.5);
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 0 14px rgba(212, 168, 75, 0.12);
`;

const CompassNeedle = styled.div<{ $angle: number }>`
  width: 4px;
  height: 18px;
  background: linear-gradient(180deg, rgba(212, 168, 75, 0.95), rgba(212, 168, 75, 0.15));
  border-radius: 999px;
  transform: ${({ $angle }) => `rotate(${-$angle}rad)`};
  transform-origin: center 11px;
  box-shadow: 0 0 12px rgba(212, 168, 75, 0.6);
  transition: transform 0.12s linear;
`;

const CompassLabel = styled.div`
  position: absolute;
  top: 3px;
  font-family: var(--font-mono);
  font-size: 8px;
  letter-spacing: 0.2em;
  color: rgba(255, 255, 255, 0.6);
`;

const CompassTick = styled.div<{ $angle: number }>`
  position: absolute;
  width: 2px;
  height: 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.35);
  box-shadow: 0 0 4px rgba(255, 255, 255, 0.25);
  transform: ${({ $angle }) => `rotate(${$angle}deg) translateY(-16px)`};
`;
const ToggleGroup = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.12);
`;

const ToggleButton = styled.button<{ $active: boolean }>`
  padding: 4px 10px;
  border-radius: 999px;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: ${({ $active }) => ($active ? 'rgba(212, 168, 75, 0.95)' : 'rgba(255,255,255,0.5)')};
  background: ${({ $active }) => ($active ? 'rgba(212, 168, 75, 0.18)' : 'transparent')};
  border: 1px solid
    ${({ $active }) => ($active ? 'rgba(212, 168, 75, 0.4)' : 'transparent')};
`;

const PresetGroup = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 6px;
`;

const PresetButton = styled.button<{ $active?: boolean }>`
  padding: 4px 10px;
  border-radius: 8px;
  font-family: var(--font-mono);
  font-size: 9px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  border: 1px solid ${({ $active }) => ($active ? 'rgba(212, 168, 75, 0.4)' : 'rgba(255,255,255,0.12)')};
  background: rgba(0, 0, 0, 0.45);
  color: ${({ $active }) => ($active ? 'rgba(212, 168, 75, 0.95)' : 'rgba(255,255,255,0.55)')};

  &:disabled {
    opacity: 0.4;
    cursor: default;
  }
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
  layout: layoutProp,
  cameraPreset: cameraPresetProp,
  className,
  onFocusChange,
  onModeChange,
  onLayoutChange,
  onPlanRequest,
  onLeaksRequest,
  onNodeDoubleClick,
}) => {
  const [internalMode, setInternalMode] = useState<GraphLensMode>(initialMode);
  const [internalFocusNodeId, setInternalFocusNodeId] = useState<GraphNodeId | undefined>(
    initialFocusNodeId
  );
  const [internalLayout, setInternalLayout] = useState(layoutProp ?? 'fibonacci');
  const [internalPreset, setInternalPreset] = useState<'home' | 'plan' | 'focus'>('home');
  const lastFreeLayoutRef = useRef(layoutProp ?? 'fibonacci');
  const [laneAnchors, setLaneAnchors] = useState<Array<{ key: LaneKey; x: number; count: number }>>(
    []
  );
  const [compassAngle, setCompassAngle] = useState(0);
  const [displayCompassAngle, setDisplayCompassAngle] = useState(0);
  const [selectedLane, setSelectedLane] = useState<LaneKey | null>(null);
  const [focusTrail, setFocusTrail] = useState<GraphNodeId[]>([]);

  const mode = initialMode ?? internalMode;
  const focusNodeId = initialFocusNodeId ?? internalFocusNodeId;
  const activeLayout = layoutProp ?? internalLayout;
  const activePreset = cameraPresetProp ?? internalPreset;
  const isPlanView = activeLayout === 'lanes';

  useEffect(() => {
    if (layoutProp) {
      setInternalLayout(layoutProp);
    }
  }, [layoutProp]);

  useEffect(() => {
    if (!isPlanView) {
      setSelectedLane(null);
    }
  }, [isPlanView]);

  useEffect(() => {
    if (activeLayout !== 'lanes') {
      lastFreeLayoutRef.current = activeLayout;
    }
  }, [activeLayout]);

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

  const handleLayoutChange = useCallback(
    (nextLayout: GraphLensProps['layout']) => {
      if (onLayoutChange) {
        if (nextLayout) {
          onLayoutChange(nextLayout);
        }
      } else {
        if (nextLayout) {
          setInternalLayout(nextLayout);
        }
      }
    },
    [onLayoutChange]
  );

  const handlePresetChange = useCallback(
    (preset: 'home' | 'plan' | 'focus') => {
      if (!cameraPresetProp) {
        setInternalPreset(preset);
      }
    },
    [cameraPresetProp]
  );

  const handlePlanToggle = useCallback(() => {
    if (isPlanView) {
      handleLayoutChange(lastFreeLayoutRef.current);
      handlePresetChange('home');
    } else {
      if (activeLayout !== 'lanes') {
        lastFreeLayoutRef.current = activeLayout;
      }
      handleLayoutChange('lanes');
      handlePresetChange('plan');
    }
  }, [activeLayout, handleLayoutChange, handlePresetChange, isPlanView]);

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
  const nodeById = useMemo(() => {
    return new Map(graph.nodes.map((node) => [node.id, node]));
  }, [graph.nodes]);

  useEffect(() => {
    if (!focusNodeId) return;
    setFocusTrail((prev) => {
      const next = [focusNodeId, ...prev.filter((id) => id !== focusNodeId)];
      return next.slice(0, 4);
    });
  }, [focusNodeId]);

  useEffect(() => {
    let rafId = 0;
    const animate = () => {
      setDisplayCompassAngle((current) => {
        const delta = Math.atan2(
          Math.sin(compassAngle - current),
          Math.cos(compassAngle - current)
        );
        const next = Math.abs(delta) < 0.001 ? compassAngle : current + delta * 0.12;
        if (Math.abs(delta) >= 0.001) {
          rafId = requestAnimationFrame(animate);
        }
        return next;
      });
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [compassAngle]);

  const laneSummary = useMemo(() => {
    const counts: Record<LaneKey, number> = {
      plan: 0,
      execute: 0,
      distract: 0,
      other: 0,
    };

    graph.nodes.forEach((node) => {
      counts[getLaneKey(node.category)] += 1;
    });

    return LANE_KEYS.filter((key) => counts[key] > 0).map((key) => ({
      key,
      label: LANE_LABELS[key],
      count: counts[key],
    }));
  }, [graph.nodes]);

  const laneAnchorsWithLabels = useMemo(() => {
    if (laneAnchors.length > 0) {
      return laneAnchors.map((lane) => ({
        ...lane,
        label: LANE_LABELS[lane.key],
      }));
    }

    const count = laneSummary.length || 1;
    return laneSummary.map((lane, index) => ({
      ...lane,
      x: (index + 0.5) / count,
    }));
  }, [laneAnchors, laneSummary]);

  const breadcrumbs = useMemo(() => {
    const items: Array<{ id: string; label: string; onClick?: () => void }> = [];
    const modeLabel: Record<GraphLensMode, string> = {
      overview: 'Overview',
      shrinkToNow: 'Now',
      routePlanning: 'Route',
      attentionLeaks: 'Leaks',
    };

    items.push({
      id: 'mode',
      label: modeLabel[mode],
      onClick: mode !== 'overview' ? () => handleModeChange('overview') : undefined,
    });
    if (isPlanView) {
      items.push({
        id: 'plan',
        label: 'Plan view',
        onClick: handlePlanToggle,
      });
    }
    if (focusNode) {
      items.push({
        id: 'focus',
        label: `Focus: ${focusNode.label}`,
        onClick: () => handleFocusChange(focusNode.id),
      });
    }
    if (mode === 'routePlanning' && routeNodeIds.length > 0) {
      const routeLabels = routeNodeIds.map((id) => nodeById.get(id)?.label ?? id);
      const routeLabel =
        routeLabels.length > 3
          ? `${routeLabels[0]} > ... > ${routeLabels[routeLabels.length - 1]}`
          : routeLabels.join(' > ');
      items.push({
        id: 'path',
        label: `Path: ${routeLabel}`,
        onClick: () => handleModeChange('routePlanning'),
      });
    }
    if (mode === 'routePlanning' && goalNodeId) {
      const goalLabel = nodeById.get(goalNodeId)?.label ?? goalNodeId;
      items.push({
        id: 'goal',
        label: `Goal: ${goalLabel}`,
        onClick: () => handleFocusChange(goalNodeId),
      });
    }

    if (focusTrail.length > 0) {
      const trailLabels = focusTrail.map((id) => nodeById.get(id)?.label ?? id);
      items.push({
        id: 'trail',
        label: `Trail: ${trailLabels.join(' · ')}`,
        onClick: () => handleFocusChange(focusTrail[0]),
      });
    }

    return items;
  }, [
    focusNode,
    goalNodeId,
    focusTrail,
    handleFocusChange,
    handleModeChange,
    handlePlanToggle,
    isPlanView,
    mode,
    nodeById,
    routeNodeIds,
  ]);

  const laneTone: Record<LaneKey, 'gold' | 'steel' | 'crimson' | 'muted'> = {
    plan: 'gold',
    execute: 'steel',
    distract: 'crimson',
    other: 'muted',
  };

  const laneHighlightNodeIds = useMemo(() => {
    if (!selectedLane || !isPlanView) return [];
    return graph.nodes
      .filter((node) => getLaneKey(node.category) === selectedLane)
      .map((node) => node.id);
  }, [graph.nodes, isPlanView, selectedLane]);

  const laneTopNodes = useMemo(() => {
    const buckets: Record<LaneKey, typeof graph.nodes> = {
      plan: [],
      execute: [],
      distract: [],
      other: [],
    };

    graph.nodes.forEach((node) => {
      buckets[getLaneKey(node.category)].push(node);
    });

    return LANE_KEYS.reduce((acc, key) => {
      const ranked = buckets[key]
        .slice()
        .sort(
          (a, b) =>
            (b.weight ?? 0) - (a.weight ?? 0) || a.label.localeCompare(b.label)
        );
      acc[key] = ranked.slice(0, 3).map((node) => node.label);
      return acc;
    }, {} as Record<LaneKey, string[]>);
  }, [graph.nodes]);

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
            layout={activeLayout}
            cameraPreset={activePreset}
            laneHighlightNodeIds={laneHighlightNodeIds}
            onLaneAnchors={setLaneAnchors}
            onCompassChange={setCompassAngle}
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

          <ControlRow>
            <ToggleGroup>
              <ToggleButton
                $active={!isPlanView}
                onClick={() => {
                  handleLayoutChange(lastFreeLayoutRef.current);
                  handlePresetChange('home');
                }}
              >
                Orbit
              </ToggleButton>
              <ToggleButton $active={isPlanView} onClick={handlePlanToggle}>
                Plan
              </ToggleButton>
            </ToggleGroup>
            <PresetGroup>
              <PresetButton
                $active={activePreset === 'home'}
                onClick={() => handlePresetChange('home')}
              >
                Home
              </PresetButton>
              <PresetButton
                $active={activePreset === 'focus'}
                onClick={() => handlePresetChange('focus')}
                disabled={!focusNodeId}
              >
                Focus
              </PresetButton>
            </PresetGroup>
            {!isPlanView && (
              <CompassWrap>
                <CompassLabel>N</CompassLabel>
                <CompassNeedle $angle={displayCompassAngle} />
                <CompassTick $angle={0} />
                <CompassTick $angle={90} />
                <CompassTick $angle={180} />
                <CompassTick $angle={270} />
              </CompassWrap>
            )}
          </ControlRow>
        </TopBar>

        {(breadcrumbs.length > 0 || selectedLane) && (
          <BreadcrumbRow>
            {breadcrumbs.map((crumb) => (
              <BreadcrumbButton
                key={crumb.id}
                type="button"
                onClick={crumb.onClick}
                disabled={!crumb.onClick}
              >
                {crumb.label}
              </BreadcrumbButton>
            ))}
            {selectedLane && (
              <IsolationPill type="button" onClick={() => setSelectedLane(null)}>
                Clear isolate
              </IsolationPill>
            )}
          </BreadcrumbRow>
        )}

        {isPlanView && laneAnchorsWithLabels.length > 0 && (
          <LaneHeaderRow>
            {laneAnchorsWithLabels.map((lane) => (
              <LaneHeaderCell
                key={lane.key}
                $tone={laneTone[lane.key]}
                $active={selectedLane === lane.key}
                style={{ left: `${lane.x * 100}%`, transform: 'translateX(-50%)' }}
                type="button"
                onClick={() =>
                  setSelectedLane((prev) => (prev === lane.key ? null : lane.key))
                }
              >
                {lane.label}
                <LaneCount>{lane.count}</LaneCount>
                {laneTopNodes[lane.key].length > 0 && (
                  <LaneTooltip data-lane-tooltip="true">
                    Top: {laneTopNodes[lane.key].join(' · ')}
                  </LaneTooltip>
                )}
              </LaneHeaderCell>
            ))}
          </LaneHeaderRow>
        )}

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
