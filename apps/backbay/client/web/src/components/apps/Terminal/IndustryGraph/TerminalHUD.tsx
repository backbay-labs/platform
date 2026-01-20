'use client';

/**
 * TerminalHUD
 *
 * 3D heads-up display for the Terminal app showing industries and workcells
 * as an interactive node graph with PCB circuit-board aesthetic background.
 */

import { Canvas } from '@react-three/fiber';
import { Suspense, useCallback, useState, useMemo, useRef } from 'react';
import styled, { keyframes } from 'styled-components';
import { QuantumField } from '@backbay/bb-ui';
import { IndustryGraph } from './IndustryGraph';
import { IndustryControls } from './IndustryControls';
import { useIndustryStore } from '@/state/industryStore';
import type { Industry, Workcell, SystemNode } from './types';

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const HUDContainer = styled.div`
  position: relative;
  width: 100%;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgVoid};
  overflow: hidden;
  cursor: crosshair;
`;

const CanvasWrapper = styled.div`
  position: absolute;
  inset: 0;
`;

const pulse = keyframes`
  0%, 100% { opacity: 0.4; }
  50% { opacity: 0.8; }
`;

const LoadingOverlay = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.bgVoid};
  color: ${({ theme }) => theme.colors.textDim};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  animation: ${pulse} 2s ease-in-out infinite;
`;

const HUDOverlay = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;
  display: flex;
  flex-direction: column;
`;

const TopBar = styled.div`
  display: flex;
  justify-content: space-between;
  padding: 16px 20px;
`;

const StatusIndicator = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: ${({ theme }) => theme.colors.textDim};
`;

const StatusDot = styled.div<{ $status: 'online' | 'degraded' | 'offline' }>`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ $status, theme }) =>
    $status === 'online' ? '#00ff88' :
    $status === 'degraded' ? '#ffaa00' : '#ff4444'};
  box-shadow: 0 0 8px ${({ $status }) =>
    $status === 'online' ? '#00ff88' :
    $status === 'degraded' ? '#ffaa00' : '#ff4444'};
`;

const BottomBar = styled.div`
  margin-top: auto;
  padding: 16px 20px;
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
`;

const NodeInfo = styled.div`
  pointer-events: auto;
  background: ${({ theme }) => theme.colors.bgSurface}ee;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 8px;
  padding: 12px 16px;
  min-width: 200px;
`;

const NodeInfoTitle = styled.div`
  font-size: 14px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBase};
  margin-bottom: 4px;
`;

const NodeInfoMeta = styled.div`
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
  font-family: ${({ theme }) => theme.fonts.mono};
`;

const ActionHint = styled.div`
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textDim};
  text-align: right;

  kbd {
    display: inline-block;
    padding: 2px 6px;
    background: ${({ theme }) => theme.colors.bgRaised};
    border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
    border-radius: 4px;
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: 10px;
    margin: 0 2px;
  }
`;

const EmptyPrompt = styled.div`
  position: absolute;
  bottom: 80px;
  left: 50%;
  transform: translateX(-50%);
  text-align: center;
  pointer-events: auto;
`;

const EmptyTitle = styled.div`
  font-size: 16px;
  color: ${({ theme }) => theme.colors.textBase};
  margin-bottom: 8px;
`;

const EmptyHint = styled.div`
  font-size: 13px;
  color: ${({ theme }) => theme.colors.textDim};
  margin-bottom: 16px;
`;

const CreateButton = styled.button`
  padding: 10px 20px;
  background: linear-gradient(135deg, ${({ theme }) => theme.colors.gold} 0%, ${({ theme }) => theme.colors.goldDim} 100%);
  border: none;
  border-radius: 6px;
  color: ${({ theme }) => theme.colors.bgVoid};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 16px ${({ theme }) => theme.colors.goldGlow};
  }
`;

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export interface TerminalHUDProps {
  industries: Industry[];
  workcells: Workcell[];
  systemNodes?: SystemNode[];
  onCreateIndustry?: () => void;
  onOpenTerminal?: (nodeId: string, category: string) => void;
}

// PCB field configuration for the terminal aesthetic
const PCB_FIELD_CONFIG: Partial<QuantumField.FieldConfig> = {
  style: 'pcb',
  paletteMode: 'gothic-void', // Deep abyss with subtle accents
  baseVisibility: 0.15,       // Visible circuit traces
  microGridStrength: 0.6,
  revealStrength: 0.8,
  copperStrength: 0.25,
  lensEnabled: true,
  lensRadius: 0.1,
  lensChromatic: 0.3,
  accentIntensity: 0.8,
  grainStrength: 0.02,
  crtStrength: 0.1,
  exposure: 0.9,
  showArrows: true,
  arrowsBlending: 'additive',
};

export function TerminalHUD({
  industries,
  workcells,
  systemNodes,
  onCreateIndustry,
  onOpenTerminal,
}: TerminalHUDProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('');

  // Lazy initialization of field bus using callback ref pattern
  const fieldBusRef = useRef<QuantumField.FieldBus | null>(null);
  const getFieldBus = useCallback(() => {
    if (!fieldBusRef.current) {
      fieldBusRef.current = QuantumField.createFieldBus(PCB_FIELD_CONFIG);
    }
    return fieldBusRef.current;
  }, []);

  // Get full industry data from store for controls
  const storeIndustries = useIndustryStore((s) => s.industries);

  // Get full industry data for controls
  const selectedIndustry = useMemo(() => {
    if (!selectedNodeId || selectedCategory !== 'industry') return null;
    return storeIndustries.find((i) => i.id === selectedNodeId) || null;
  }, [selectedNodeId, selectedCategory, storeIndustries]);

  // Find selected node details
  const selectedNode = useMemo(() => {
    if (!selectedNodeId) return null;

    const industry = industries.find(i => i.id === selectedNodeId);
    if (industry) {
      return {
        type: 'industry' as const,
        name: industry.name,
        meta: `${industry.type.toUpperCase()} • ${industry.status}`,
        data: industry,
      };
    }

    const workcell = workcells.find(w => w.id === selectedNodeId);
    if (workcell) {
      return {
        type: 'workcell' as const,
        name: workcell.id,
        meta: workcell.branch || 'main',
        data: workcell,
      };
    }

    const sysNode = systemNodes?.find(n => n.id === selectedNodeId);
    if (sysNode) {
      return {
        type: 'system' as const,
        name: sysNode.name,
        meta: `${sysNode.type.toUpperCase()} • ${sysNode.status}`,
        data: sysNode,
      };
    }

    return null;
  }, [selectedNodeId, industries, workcells, systemNodes]);

  // Handle node selection
  const handleNodeSelect = useCallback((nodeId: string | null, category: string) => {
    setSelectedNodeId(nodeId);
    setSelectedCategory(category);
  }, []);

  // Handle double-click to open terminal
  const handleNodeDoubleClick = useCallback((nodeId: string, category: string) => {
    onOpenTerminal?.(nodeId, category);
  }, [onOpenTerminal]);

  // Determine system status
  const systemStatus = useMemo(() => {
    const hasActiveIndustry = industries.some(i => i.status === 'active');
    const hasError = industries.some(i => i.status === 'error');
    if (hasError) return 'degraded';
    if (hasActiveIndustry) return 'online';
    return 'offline';
  }, [industries]);

  const isEmpty = industries.length === 0 && workcells.length === 0;

  // Field surface interaction handlers
  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    const bus = getFieldBus();
    bus.emit({
      kind: 'hover',
      id: 'terminal-hud',
      clientX: e.clientX,
      clientY: e.clientY,
      intent: e.shiftKey ? 'etch' : 'probe',
      ts: Date.now(),
    });
  }, [getFieldBus]);

  const handleMouseLeave = useCallback(() => {
    const bus = getFieldBus();
    bus.emit({
      kind: 'hover-leave',
      id: 'terminal-hud',
      ts: Date.now(),
    });
  }, [getFieldBus]);

  const handleClick = useCallback((e: React.MouseEvent) => {
    const bus = getFieldBus();
    bus.emit({
      kind: 'burst',
      id: 'terminal-hud',
      clientX: e.clientX,
      clientY: e.clientY,
      amplitude: 0.9,
      radius: 0.15,
      ts: Date.now(),
    });
  }, [getFieldBus]);

  // Merged config for PCB field
  const pcbConfig = useMemo(() => ({
    ...QuantumField.DEFAULT_FIELD_CONFIG,
    ...PCB_FIELD_CONFIG,
  }), []);

  return (
    <HUDContainer
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={handleClick}
    >
      <CanvasWrapper>
        <Canvas
          camera={{ position: [0, 0, 8], fov: 50 }}
          dpr={[1, 2]}
          gl={{ antialias: true, alpha: false }}
          style={{ background: '#030308' }}
        >
          <Suspense fallback={null}>
            {/* PCB circuit board background layer */}
            <QuantumField.PcbField
              bus={getFieldBus()}
              config={pcbConfig}
            />

            {/* Graph overlaid on PCB substrate */}
            <IndustryGraph
              industries={industries}
              workcells={workcells}
              systemNodes={systemNodes}
              selectedNodeId={selectedNodeId}
              onNodeSelect={handleNodeSelect}
              onNodeDoubleClick={handleNodeDoubleClick}
              layout="fibonacci"
              embedMode={true}
            />
          </Suspense>
        </Canvas>
      </CanvasWrapper>

      {/* HUD Overlay */}
      <HUDOverlay>
        <TopBar>
          <StatusIndicator>
            <StatusDot $status={systemStatus} />
            SYSTEM {systemStatus.toUpperCase()}
          </StatusIndicator>
          <StatusIndicator>
            {industries.length} INDUSTRIES • {workcells.length} WORKCELLS
          </StatusIndicator>
        </TopBar>

        <BottomBar>
          {selectedIndustry ? (
            <IndustryControls
              industry={selectedIndustry}
              onClose={() => {
                setSelectedNodeId(null);
                setSelectedCategory('');
              }}
            />
          ) : selectedNode ? (
            <NodeInfo>
              <NodeInfoTitle>{selectedNode.name}</NodeInfoTitle>
              <NodeInfoMeta>{selectedNode.meta}</NodeInfoMeta>
            </NodeInfo>
          ) : (
            <div />
          )}
          <ActionHint>
            <kbd>Click</kbd> Select node
            <br />
            <kbd>Double-click</kbd> Open terminal
            <br />
            <kbd>Shift+hover</kbd> Etch traces
          </ActionHint>
        </BottomBar>
      </HUDOverlay>

      {/* Empty state prompt */}
      {isEmpty && (
        <EmptyPrompt>
          <EmptyTitle>No active industries</EmptyTitle>
          <EmptyHint>Create one to begin manufacturing.</EmptyHint>
          <CreateButton onClick={onCreateIndustry}>
            New Industry
          </CreateButton>
        </EmptyPrompt>
      )}
    </HUDContainer>
  );
}
