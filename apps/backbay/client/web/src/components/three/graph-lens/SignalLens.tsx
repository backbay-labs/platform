'use client';

/**
 * Signal Lens
 *
 * Graph lens integrated with the signal system and progressive disclosure.
 * See: docs/specs/backbay/lens-console-primitives.md
 *
 * This is the "wired" version of GraphLens that uses:
 * - lensStore for disclosure layer state
 * - LensConsole for intent surface
 * - Signal-driven node/edge styling
 */

import { Canvas } from '@react-three/fiber';
import React, { useCallback, useEffect, useRef } from 'react';
import * as THREE from 'three';
import styled from 'styled-components';

import type { GraphNodeId, GraphSnapshot } from '@/components/three/graph/types';
import type { ActionType, SignalMap, NodeStatus, DisclosureConfig } from '@/types/primitives';
import { useLensStore } from '@/state/lensStore';
import { DEFAULT_DISCLOSURE_CONFIG } from '@/types/primitives';
import { LensConsole } from '@/components/shared/Console';

import { SignalLensScene } from './SignalLensScene';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface SignalLensProps {
  /** Graph data */
  graph: GraphSnapshot;
  /** Signal map per node */
  nodeSignals?: Record<string, Partial<SignalMap>>;
  /** Status per node */
  nodeStatuses?: Record<string, NodeStatus>;
  /** Layout algorithm */
  layout?: 'fibonacci' | 'force' | 'ring' | 'custom';
  /** Disclosure configuration overrides */
  disclosureConfig?: Partial<DisclosureConfig>;
  /** Show console */
  showConsole?: boolean;
  /** Custom class name */
  className?: string;
  /** Called when an action is executed */
  onAction?: (type: ActionType, targetId: string, targetId2?: string) => void;
  /** Called when a node is selected */
  onNodeSelect?: (nodeId: string | null) => void;
  /** Called when a node is double-clicked */
  onNodeDoubleClick?: (nodeId: string) => void;
}

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const Container = styled.div`
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 520px;
  border-radius: 16px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: radial-gradient(
      circle at 20% 20%,
      ${({ theme }) => theme.colors.goldGlow},
      transparent 55%
    ),
    radial-gradient(circle at 80% 10%, ${({ theme }) => theme.colors.steelGlow}, transparent 50%),
    linear-gradient(160deg, #040405, #09080c 55%, #07060a 100%);
  overflow: hidden;
`;

const Overlay = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 16px;
`;

const TopBar = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const InfoPill = styled.div`
  padding: 6px 10px;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.6);
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  backdrop-filter: blur(8px);
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  text-transform: uppercase;
  letter-spacing: 0.18em;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const InfoValue = styled.span`
  margin-left: 8px;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  text-transform: none;
  letter-spacing: 0.08em;
  color: ${({ theme }) => theme.colors.gold};
`;

const DisclosureBadge = styled.div<{ $layer: string }>`
  padding: 4px 8px;
  border-radius: 6px;
  background: ${({ $layer, theme }) =>
    $layer === 'L3'
      ? theme.colors.goldGlow
      : $layer === 'L2'
        ? theme.colors.steelGlow
        : 'rgba(0, 0, 0, 0.4)'};
  border: 1px solid
    ${({ $layer, theme }) =>
      $layer === 'L3' ? theme.colors.gold : $layer === 'L2' ? theme.colors.steel : 'transparent'};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.2em;
  color: ${({ $layer, theme }) =>
    $layer === 'L3'
      ? theme.colors.gold
      : $layer === 'L2'
        ? theme.colors.steelBright
        : theme.colors.textMuted};
`;

const BottomSection = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  pointer-events: auto;
`;

const StatusRow = styled.div`
  display: flex;
  gap: 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  text-transform: uppercase;
  letter-spacing: 0.16em;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ConsoleWrapper = styled.div`
  width: min(540px, 100%);
`;

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export const SignalLens: React.FC<SignalLensProps> = ({
  graph,
  nodeSignals = {},
  nodeStatuses = {},
  layout = 'fibonacci',
  disclosureConfig,
  showConsole = true,
  className,
  onAction,
  onNodeSelect,
  onNodeDoubleClick,
}) => {
  const hoverTimeoutRef = useRef<number | null>(null);

  // Lens store state
  const disclosureLayer = useLensStore((s) => s.disclosureLayer);
  const focus = useLensStore((s) => s.focus);
  const setDisclosureConfig = useLensStore((s) => s.setDisclosureConfig);
  const setDisclosureLayer = useLensStore((s) => s.setDisclosureLayer);
  const hoverNode = useLensStore((s) => s.hoverNode);
  const selectNode = useLensStore((s) => s.selectNode);
  const setNodeSignals = useLensStore((s) => s.setNodeSignals);
  const showPassive = useLensStore((s) => s.showPassive);
  const showAssist = useLensStore((s) => s.showAssist);
  const clearFocus = useLensStore((s) => s.clearFocus);

  const config = { ...DEFAULT_DISCLOSURE_CONFIG, ...disclosureConfig };

  // Sync disclosure config
  useEffect(() => {
    if (disclosureConfig) {
      setDisclosureConfig(disclosureConfig);
    }
  }, [disclosureConfig, setDisclosureConfig]);

  // Sync external signals to store
  useEffect(() => {
    Object.entries(nodeSignals).forEach(([nodeId, signals]) => {
      setNodeSignals(nodeId, signals);
    });
  }, [nodeSignals, setNodeSignals]);

  // Initialize console message
  useEffect(() => {
    const urgentNodes = graph.nodes.filter((n) => {
      const signals = nodeSignals[n.id];
      return signals && (signals.urgency ?? 0) > 0.5;
    });
    const driftedNodes = graph.nodes.filter((n) => {
      const signals = nodeSignals[n.id];
      return signals && (signals.drift ?? 0) > 0.3;
    });

    if (urgentNodes.length > 0 || driftedNodes.length > 0) {
      const parts = [];
      if (urgentNodes.length > 0) parts.push(`${urgentNodes.length} urgent`);
      if (driftedNodes.length > 0) parts.push(`${driftedNodes.length} drifted`);
      showPassive(`${parts.join(', ')} node${urgentNodes.length + driftedNodes.length > 1 ? 's' : ''} need attention.`);
    } else {
      showPassive('Stable. All nodes within thresholds.');
    }
  }, [graph.nodes, nodeSignals, showPassive]);

  // Handle hover with dwell detection
  const handleNodeHover = useCallback(
    (nodeId: GraphNodeId | null) => {
      // Clear existing timeout
      if (hoverTimeoutRef.current) {
        window.clearTimeout(hoverTimeoutRef.current);
        hoverTimeoutRef.current = null;
      }

      hoverNode(nodeId);

      if (nodeId && disclosureLayer === 'L0') {
        // Start dwell timer for L1 transition
        hoverTimeoutRef.current = window.setTimeout(() => {
          const node = graph.nodes.find((n) => n.id === nodeId);
          const signals = nodeSignals[nodeId];

          setDisclosureLayer('L1');

          if (node && signals) {
            const reason =
              (signals.drift ?? 0) > 0.3
                ? `Drifting from plan. Last update ${formatTimeAgo(Date.now() - 3600000)}.`
                : (signals.urgency ?? 0) > 0.5
                  ? 'Time-sensitive. Action may be needed soon.'
                  : 'Stable state.';

            showAssist(`${node.label}: ${reason}`, {
              action: 'focus',
              targetId: nodeId,
              reason: 'Click to see details',
            });
          }
        }, config.hoverDwellMs);
      } else if (!nodeId && disclosureLayer === 'L1') {
        // Return to L0 on hover out
        setDisclosureLayer('L0');
      }
    },
    [
      disclosureLayer,
      graph.nodes,
      nodeSignals,
      hoverNode,
      setDisclosureLayer,
      showAssist,
      config.hoverDwellMs,
    ]
  );

  // Handle node selection
  const handleNodeClick = useCallback(
    (nodeId: GraphNodeId) => {
      selectNode(nodeId);
      onNodeSelect?.(nodeId);

      const node = graph.nodes.find((n) => n.id === nodeId);
      const signals = nodeSignals[nodeId];
      const status = nodeStatuses[nodeId];

      if (node) {
        // Build assist message
        let summary = `${node.label}`;
        if (status === 'failed') {
          summary += ' — Last run failed.';
        } else if (status === 'stale') {
          summary += ' — Data is stale.';
        } else if ((signals?.drift ?? 0) > 0.3) {
          summary += ' — Drifting from plan.';
        } else {
          summary += ' — Stable.';
        }

        // Suggest appropriate action
        let suggestedAction: ActionType = 'focus';
        let reason = 'View local subgraph';

        if (status === 'failed' || status === 'stale') {
          suggestedAction = 'rerun';
          reason = 'Rerun with latest inputs';
        } else if ((signals?.drift ?? 0) > 0.5) {
          suggestedAction = 'rerun';
          reason = 'Sync with current state';
        } else if ((signals?.effort ?? 0) > 0.6) {
          suggestedAction = 'split';
          reason = 'Break into smaller tasks';
        }

        showAssist(summary, {
          action: suggestedAction,
          targetId: nodeId,
          reason,
        });
      }
    },
    [graph.nodes, nodeSignals, nodeStatuses, selectNode, showAssist, onNodeSelect]
  );

  // Handle background click
  const handleBackgroundClick = useCallback(() => {
    clearFocus();
    onNodeSelect?.(null);
  }, [clearFocus, onNodeSelect]);

  // Handle action execution
  const handleAction = useCallback(
    (type: ActionType, targetId: string, targetId2?: string) => {
      onAction?.(type, targetId, targetId2);

      // After action, return to appropriate state
      if (focus.selectedNodeId) {
        const node = graph.nodes.find((n) => n.id === focus.selectedNodeId);
        if (node) {
          showAssist(`${node.label} — Action "${type}" applied.`, undefined);
        }
      }
    },
    [onAction, focus.selectedNodeId, graph.nodes, showAssist]
  );

  // Cleanup hover timeout on unmount
  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) {
        window.clearTimeout(hoverTimeoutRef.current);
      }
    };
  }, []);

  const focusNode = focus.selectedNodeId
    ? graph.nodes.find((n) => n.id === focus.selectedNodeId)
    : null;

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
        <SignalLensScene
          graph={graph}
          nodeSignals={nodeSignals}
          nodeStatuses={nodeStatuses}
          selectedNodeId={focus.selectedNodeId}
          hoveredNodeId={focus.hoveredNodeId}
          disclosureLayer={disclosureLayer}
          layout={layout}
          onNodeClick={handleNodeClick}
          onNodeHover={handleNodeHover}
          onNodeDoubleClick={onNodeDoubleClick}
          onBackgroundClick={handleBackgroundClick}
        />
      </Canvas>

      <Overlay>
        <TopBar>
          <DisclosureBadge $layer={disclosureLayer}>{disclosureLayer}</DisclosureBadge>

          {focusNode && (
            <InfoPill>
              Focus
              <InfoValue>{focusNode.label}</InfoValue>
            </InfoPill>
          )}

          <InfoPill>
            <span>{graph.nodes.length} nodes</span>
          </InfoPill>
        </TopBar>

        <BottomSection>
          <StatusRow>
            <span>
              {Object.values(nodeStatuses).filter((s) => s === 'failed').length > 0 && (
                <span style={{ color: '#dc143c' }}>
                  {Object.values(nodeStatuses).filter((s) => s === 'failed').length} failed
                </span>
              )}
            </span>
          </StatusRow>

          {showConsole && (
            <ConsoleWrapper>
              <LensConsole onAction={handleAction} />
            </ConsoleWrapper>
          )}
        </BottomSection>
      </Overlay>
    </Container>
  );
};

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function formatTimeAgo(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default SignalLens;
