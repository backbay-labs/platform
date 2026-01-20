'use client';

/**
 * NexusCanvas
 *
 * 3D workspace visualization using React Three Fiber.
 * Shows clusters and items in a spatial view with an ambient hex-lattice
 * energy field that responds to workspace activity.
 *
 * The field uses a cathedral palette (purple/gold) to harmonize with
 * gold cluster cards and cyan agent highlights. Activity bursts when
 * items change state, creating a living substrate that reflects the
 * pulse of the workspace.
 */

import { Canvas, useThree, ThreeEvent } from '@react-three/fiber';
import { CameraControls, CameraControlsImpl } from '@react-three/drei';
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import * as THREE from 'three';
import type CameraControlsType from 'camera-controls';
import { QuantumField } from '@backbay/bb-ui';
import {
  useNexusStore,
  useNexusItems,
  useNexusClusters,
  useSprawlStack,
  useGlobalLayoutMode,
  useFocusedItem,
  useCameraResetRequested,
} from '@/state/nexusStore';
import { NexusNode } from './NexusNode';
import { NexusConnections } from './NexusConnection';
import { SprawledItems } from './SprawledItems';
import { ClusterCarousel } from './ClusterCarousel';
import { CameraRelativeShelf } from './CameraRelativeShelf';
import { calculateLayout, toLayoutItems } from './layouts';
import { LAYER_Y_OFFSET } from './constants';
import { DraggableNexusItem } from './DraggableNexusItem';
import { NexusDiegeticPanel } from './NexusDiegeticPanel';
import { NexusExplorer, type NexusExplorerPose, type NexusExplorerSpawn } from './NexusExplorer';
import { NexusClusterDocks } from './NexusClusterDocks';
import { NexusClusterFieldAnchors } from './NexusClusterFieldAnchors';

// Quantum field "floor" height (world units)
const FIELD_FLOOR_Y = -0.02;
const FIELD_PLANE_SIZE = 220;
const CLUSTER_CONTENT_Y = 0.85;

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const Container = styled.div`
  width: 100%;
  height: 100%;
  position: relative;
  background: #030308;
`;

const CanvasWrapper = styled.div`
  position: absolute;
  inset: 0;
`;

const AutopilotOverlay = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;
  display: flex;
  justify-content: flex-end;
  align-items: flex-start;
  padding: 80px 18px 18px;
`;

const AutopilotCard = styled.div`
  width: 320px;
  border-radius: 12px;
  border: 1px solid rgba(212, 168, 75, 0.18);
  background: rgba(6, 7, 10, 0.62);
  box-shadow:
    0 18px 60px rgba(0, 0, 0, 0.55),
    0 0 1px rgba(212, 168, 75, 0.22);
  backdrop-filter: blur(18px);
  padding: 14px 14px 12px;
  font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
  color: rgba(255, 255, 255, 0.88);
`;

const AutopilotHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
`;

const AutopilotTitle = styled.div`
  font-size: 11px;
  letter-spacing: 0.08em;
  font-weight: 700;
  color: rgba(212, 168, 75, 0.95);
`;

const AutopilotTag = styled.div`
  font-size: 10px;
  letter-spacing: 0.08em;
  border-radius: 999px;
  padding: 3px 8px;
  border: 1px solid rgba(0, 240, 255, 0.18);
  background: rgba(0, 240, 255, 0.08);
  color: rgba(0, 240, 255, 0.9);
`;

const AutopilotLine = styled.div<{ $delayMs: number }>`
  font-size: 11px;
  line-height: 1.6;
  letter-spacing: 0.03em;
  opacity: 0;
  transform: translateY(6px);
  animation: autopilot-line-in 520ms ease forwards;
  animation-delay: ${({ $delayMs }) => `${$delayMs}ms`};

  @keyframes autopilot-line-in {
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
`;

// -----------------------------------------------------------------------------
// Nexus Field Configuration
// -----------------------------------------------------------------------------
// The field serves as an ambient energy substrate that responds to workspace
// activity. It uses a hex lattice for an organic, constellation-like feel that
// harmonizes with the gold cluster cards and cyan agent accents.

const NEXUS_FIELD_CONFIG: Partial<QuantumField.FieldConfig> = {
  style: 'pcb',

  // Hex lattice for geometric honeycomb pattern
  latticeMode: 'hex',

  // Amber palette: matches Backbay gold + steel theme
  paletteMode: 'amber',

  // Base visibility - always show the micro grid
  baseVisibility: 0.6,

  // Micro grid only - fine hex lattice
  microGrid1: 100,   // Dense fine hexagons
  microGrid2: 200,   // Even finer detail layer
  microGridStrength: 0.9,  // High visibility for micro grid

  // Disable hover reveal effect entirely - no bloom/glow on hover
  revealStrength: 0.0,

  // No copper traces (removes the large macro grid lines completely)
  copperStrength: 0.0,

  // Disable phase lens cursor effect
  lensEnabled: false,

  // Muted colors - subtle hex pattern
  accentIntensity: 0.4,
  iridescenceStrength: 0.1,
  iridescenceScale: 25,

  // Atmospheric effects - minimal
  grainStrength: 0.005,
  crtStrength: 0.0,
  exposure: 0.9,
  filmic: 0.5,

  // No vector arrows
  showArrows: false,

  // No domain warp - clean straight hex lines
  microWarp: 0.0,
};

// -----------------------------------------------------------------------------
// Helper: Convert store position to Vector3
// -----------------------------------------------------------------------------

function toVector3(pos?: { x: number; y: number; z: number }): THREE.Vector3 {
  return pos ? new THREE.Vector3(pos.x, pos.y, pos.z) : new THREE.Vector3(0, 0, 0);
}

// -----------------------------------------------------------------------------
// Scene Content (inside Canvas)
// -----------------------------------------------------------------------------

interface SceneContentProps {
  viewMode: 'galaxy' | 'grid';
  controlMode: 'camera' | 'explore';
  onItemSelect?: (id: string | null, modifiers?: SelectionModifiers) => void;
  onItemDoubleClick?: (id: string) => void;
  onItemRightClick?: (id: string, event: MouseEvent) => void;
  /** Ref to camera-controls (drei CameraControls) */
  controlsRef: React.MutableRefObject<CameraControlsType | null>;
  /** When set, CameraController initializes to this pose (used when exiting explore mode) */
  initialCameraLookAt?: { position: [number, number, number]; target: [number, number, number] } | null;
  onInitialCameraLookAtApplied?: () => void;
}

function SceneContent({
  viewMode,
  controlMode,
  onItemSelect,
  onItemDoubleClick,
  onItemRightClick,
  controlsRef,
  initialCameraLookAt,
  onInitialCameraLookAtApplied,
}: SceneContentProps) {
  const items = useNexusItems();
  const clusters = useNexusClusters();
  const selectedIds = useNexusStore((s) => s.selectedIds);
  const hoveredId = useNexusStore((s) => s.hoveredId);
  const focusedItemId = useNexusStore((s) => s.focusedItemId);
  const sprawlStack = useSprawlStack();
  const layoutMode = useGlobalLayoutMode();
  const setHovered = useNexusStore((s) => s.setHovered);
  const setSelected = useNexusStore((s) => s.setSelected);
  const focusItem = useNexusStore((s) => s.focusItem);

  const itemsArray = useMemo(() => Object.values(items), [items]);

  // Get items not in any cluster (floating)
  const floatingItems = useMemo(() => {
    return itemsArray.filter((item) => !item.clusterId);
  }, [itemsArray]);

  // Calculate sprawled item positions for each layer
  // Layer stacking: each layer is at layerIndex * LAYER_Y_OFFSET
  const sprawledItemPositions = useMemo(() => {
    const positions = new Map<string, THREE.Vector3>();

    sprawlStack.forEach((clusterId, layerIndex) => {
      const cluster = clusters[clusterId];
      if (!cluster) return;

      const clusterItems = cluster.items
        .map((id) => items[id])
        .filter(Boolean);

      const clusterCenter = toVector3(cluster.position);
      clusterCenter.y += CLUSTER_CONTENT_Y;

      // Calculate positions using the same layout system as SprawledItems.
      // Layout runs at base layerIndex=0; stacking is applied separately.
      const layoutResult = calculateLayout(
        toLayoutItems(clusterItems),
        cluster.layoutMode || layoutMode,
        0,
        {
          spacing: 2.5,
          centerX: clusterCenter.x,
          centerY: clusterCenter.y,
          centerZ: clusterCenter.z,
        }
      );
      const layoutPositions = layoutResult.positions;

      // Layer Y offset - each layer stacks vertically
      // Layer 0 at base, layer 1 above, etc.
      const yOffset = layerIndex * LAYER_Y_OFFSET;

      // Store positions with layer offset applied (for connections)
      cluster.items.forEach((itemId) => {
        const pos = layoutPositions.get(itemId);
        if (pos) {
          positions.set(
            itemId,
            new THREE.Vector3(pos.x, pos.y + yOffset, pos.z)
          );
        }
      });
    });

    return positions;
  }, [sprawlStack, clusters, items, layoutMode]);

  // Build connections data for rendering
  const connectionsData = useMemo(() => {
    const result: Array<{
      connection: { id: string; sourceId: string; targetId: string; type: 'data-flow' | 'dependency' | 'agent-task' | 'related' };
      startPosition: THREE.Vector3;
      endPosition: THREE.Vector3;
      isCrossLayer?: boolean;
    }> = [];

    // Helper to get the actual position of an item (considering sprawl state)
    const getItemPosition = (itemId: string): THREE.Vector3 => {
      // Check if the item is in a sprawled cluster
      const sprawledPos = sprawledItemPositions.get(itemId);
      if (sprawledPos) {
        return sprawledPos;
      }

      // Otherwise use the item's stored position
      const item = items[itemId];
      return toVector3(item?.position);
    };

    // Helper to determine which layer an item is in (-1 if not sprawled)
    const getItemLayer = (itemId: string): number => {
      const item = items[itemId];
      if (!item?.clusterId) return -1;

      const layerIndex = sprawlStack.indexOf(item.clusterId);
      return layerIndex;
    };

    itemsArray.forEach((item) => {
      if (item.connections) {
        item.connections.forEach((conn, idx) => {
          const targetItem = items[conn.targetId];
          if (targetItem) {
            const sourceLayer = getItemLayer(item.id);
            const targetLayer = getItemLayer(conn.targetId);
            const isCrossLayer = sourceLayer !== targetLayer && sourceLayer >= 0 && targetLayer >= 0;

            result.push({
              connection: {
                id: `${item.id}-${conn.targetId}-${idx}`,
                sourceId: item.id,
                targetId: conn.targetId,
                type: conn.type,
              },
              startPosition: getItemPosition(item.id),
              endPosition: getItemPosition(conn.targetId),
              isCrossLayer,
            });
          }
        });
      }
    });

    return result;
  }, [itemsArray, items, sprawledItemPositions, sprawlStack]);

  const handleNodeClick = useCallback((id: string, modifiers?: SelectionModifiers) => {
    // Pass modifiers to parent for multi-select handling
    onItemSelect?.(id, modifiers);
  }, [onItemSelect]);

  const handleNodeDoubleClick = useCallback((id: string) => {
    // Double click focuses (snaps camera + opens detail panel)
    focusItem(id);
    onItemDoubleClick?.(id);
  }, [focusItem, onItemDoubleClick]);

  const handleNodeContextMenu = useCallback((id: string, e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onItemRightClick?.(id, e.nativeEvent);
  }, [onItemRightClick]);

  const handleBackgroundClick = useCallback(() => {
    setSelected([]);
    onItemSelect?.(null);
  }, [setSelected, onItemSelect]);

  // Handle carousel cluster selection
  const handleCarouselClusterClick = useCallback(
    (_clusterId: string) => {
      // The carousel will auto-sprawl via setActiveCluster
      // This callback is for additional handling if needed
    },
    []
  );

  const focusedPanel = useMemo(() => {
    if (controlMode !== 'camera') return null;
    if (!focusedItemId) return null;
    const item = items[focusedItemId];
    if (!item) return null;

    const worldPos =
      sprawledItemPositions.get(focusedItemId)?.clone() ??
      toVector3(item.position);

    return {
      title: item.title,
      subtitle: `${item.type.toUpperCase()} · ${item.status.toUpperCase()}`,
      position: new THREE.Vector3(worldPos.x, worldPos.y + 1.4, worldPos.z),
    };
  }, [controlMode, focusedItemId, items, sprawledItemPositions]);

  return (
    <>
      {/* Background plane for deselection */}
      <BackgroundPlane onClick={handleBackgroundClick} />

      {/* Cluster "places" (world anchored docks / beacons) */}
      <NexusClusterDocks controlMode={controlMode} />

      {/* Cluster Carousel - camera-relative left-edge semicircle (kept out of the main workspace) */}
      {controlMode === 'camera' && (
        <CameraRelativeShelf xOffset={-7} yOffset={-0.5} zOffset={-18}>
          <ClusterCarousel onClusterClick={handleCarouselClusterClick} />
        </CameraRelativeShelf>
      )}

      {/* Render sprawled items for each sprawled cluster */}
      {sprawlStack.map((clusterId, layerIndex) => {
        const cluster = clusters[clusterId];
        if (!cluster) return null;

        const clusterItems = cluster.items
          .map((id) => items[id])
          .filter(Boolean);

        const isTopLayer = layerIndex === sprawlStack.length - 1;
        const clusterCenter = toVector3(cluster.position);
        clusterCenter.y += CLUSTER_CONTENT_Y;

        return (
          <SprawledItems
            key={`sprawl-${clusterId}`}
            clusterId={clusterId}
            items={clusterItems}
            layerIndex={layerIndex}
            totalLayers={sprawlStack.length}
            isActive={isTopLayer}
            interactive={controlMode === 'camera'}
            selectedIds={selectedIds}
            hoveredId={hoveredId}
            focusedItemId={focusedItemId}
            clusterCenter={clusterCenter}
            layoutMode={cluster.layoutMode || layoutMode}
            onItemClick={(id, modifiers) => handleNodeClick(id, modifiers)}
            onItemDoubleClick={(id) => handleNodeDoubleClick(id)}
          />
        );
      })}

      {/* Render floating items (not in clusters) */}
      {floatingItems.map((item) => (
        <DraggableNexusItem
          key={item.id}
          itemId={item.id}
          position={item.position}
          enabled={controlMode === 'camera' && viewMode === 'galaxy'}
          controlsRef={controlsRef}
        >
          <NexusNode
            item={{
              id: item.id,
              type: item.type,
              label: item.title,
              status: item.status === 'active' ? 'active' :
                      item.status === 'running' ? 'running' :
                      item.status === 'error' ? 'error' : 'idle',
              activityLevel: item.activityLevel,
              position: toVector3(item.position),
            }}
            isSelected={selectedIds.includes(item.id)}
            isHovered={hoveredId === item.id}
            isFocused={focusedItemId === item.id}
            isLeaf={item.isLeaf !== false}
            isMultiSelected={selectedIds.length > 1 && selectedIds.includes(item.id)}
            onClick={controlMode === 'camera' ? (modifiers) => handleNodeClick(item.id, modifiers) : undefined}
            onDoubleClick={controlMode === 'camera' ? () => handleNodeDoubleClick(item.id) : undefined}
            onPointerOver={controlMode === 'camera' ? () => setHovered(item.id) : undefined}
            onPointerOut={controlMode === 'camera' ? () => setHovered(null) : undefined}
            onContextMenu={controlMode === 'camera' ? (e) => handleNodeContextMenu(item.id, e) : undefined}
          />
        </DraggableNexusItem>
      ))}

      {/* Render connections */}
      <NexusConnections
        connections={connectionsData}
        highlightedItemId={hoveredId || (selectedIds.length === 1 ? selectedIds[0] : null)}
      />

      {/* Diegetic "focus card" */}
      {focusedPanel && (
        <NexusDiegeticPanel
          title={focusedPanel.title}
          subtitle={focusedPanel.subtitle}
          position={focusedPanel.position}
          visible
        />
      )}

      {/* Camera controller for animating to focused items */}
      <CameraController
        viewMode={viewMode}
        controlMode={controlMode}
        controlsRef={controlsRef}
        sprawledItemPositions={sprawledItemPositions}
        initialLookAt={initialCameraLookAt}
        onInitialLookAtApplied={onInitialCameraLookAtApplied}
        animationDuration={0.5}
        focusDistance={12}
      />
    </>
  );
}

// -----------------------------------------------------------------------------
// Background Click Handler
// -----------------------------------------------------------------------------

interface BackgroundPlaneProps {
  onClick: () => void;
}

function BackgroundPlane({ onClick }: BackgroundPlaneProps) {
  const { viewport } = useThree();

  return (
    <mesh
      position={[0, 0, -10]}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <planeGeometry args={[viewport.width * 4, viewport.height * 4]} />
      <meshBasicMaterial transparent opacity={0} />
    </mesh>
  );
}

// -----------------------------------------------------------------------------
// Quantum Field Floor (always visible)
// -----------------------------------------------------------------------------

interface FieldFloorProps {
  bus: QuantumField.FieldBus;
  config: QuantumField.FieldConfig;
}

function FieldFloor({ bus, config }: FieldFloorProps) {
  return (
    <group rotation={[-Math.PI / 2, 0, 0]} position={[0, FIELD_FLOOR_Y, 0]}>
      <QuantumField.PcbField
        bus={bus}
        config={config}
        worldPlaneSize={{ width: FIELD_PLANE_SIZE, height: FIELD_PLANE_SIZE }}
      />
    </group>
  );
}

// -----------------------------------------------------------------------------
// Camera Controller - Animates camera to focused item
// -----------------------------------------------------------------------------

interface CameraControllerProps {
  viewMode: 'galaxy' | 'grid';
  controlMode: 'camera' | 'explore';
  /** Reference to camera-controls (drei CameraControls) */
  controlsRef: React.MutableRefObject<CameraControlsType | null>;
  /** Map of item IDs to their sprawled positions */
  sprawledItemPositions: Map<string, THREE.Vector3>;
  /** Override pose used when (re)entering camera mode */
  initialLookAt?: { position: [number, number, number]; target: [number, number, number] } | null;
  onInitialLookAtApplied?: () => void;
  /** Duration of the camera animation in seconds */
  animationDuration?: number;
  /** Distance from the focused item */
  focusDistance?: number;
}

// Default camera position and target for reset
// Elevated for a guided overview angle
const GALAXY_CAMERA_POSITION = new THREE.Vector3(0, 9, 24);
const GALAXY_CAMERA_TARGET = new THREE.Vector3(0, 0, 0);
// Grid view is near top-down; small Z offset avoids lookAt/up colinearity.
// Keep Z comfortably positive to avoid QuantumField plane-size degeneracy.
const GRID_CAMERA_POSITION = new THREE.Vector3(0, 30, 16);
const GRID_CAMERA_TARGET = new THREE.Vector3(0, 0, 0);

function CameraController({
  viewMode,
  controlMode,
  controlsRef,
  sprawledItemPositions,
  initialLookAt,
  onInitialLookAtApplied,
  focusDistance = 5,
}: CameraControllerProps) {
  const { camera } = useThree();
  const focusedItem = useFocusedItem();
  const items = useNexusItems();
  const clusters = useNexusClusters();
  const activeClusterId = useNexusStore((s) => s.activeClusterId);
  const cameraResetRequested = useCameraResetRequested();
  const clearCameraReset = useNexusStore((s) => s.clearCameraReset);

  const hasInitializedRef = useRef(false);
  const scratchTarget = useRef(new THREE.Vector3());
  const scratchOffset = useRef(new THREE.Vector3());
  const scratchNextTarget = useRef(new THREE.Vector3());
  const scratchNextPosition = useRef(new THREE.Vector3());
  const prevFocusedIdRef = useRef<string | null>(null);
  const prevActiveClusterIdRef = useRef<string | null>(activeClusterId);
  const prevViewModeRef = useRef<'galaxy' | 'grid'>(viewMode);

  const getViewPreset = useCallback((mode: 'galaxy' | 'grid') => {
    return mode === 'grid'
      ? { position: GRID_CAMERA_POSITION, target: GRID_CAMERA_TARGET }
      : { position: GALAXY_CAMERA_POSITION, target: GALAXY_CAMERA_TARGET };
  }, []);

  // Initialize controls to the current view preset.
  useEffect(() => {
    if (controlMode !== 'camera') {
      hasInitializedRef.current = false;
      return;
    }
    const controls = controlsRef.current;
    if (!controls) return;
    if (hasInitializedRef.current) return;

    if (initialLookAt) {
      const [px, py, pz] = initialLookAt.position;
      const [tx, ty, tz] = initialLookAt.target;
      controls.setLookAt(px, py, pz, tx, ty, tz, false);
      onInitialLookAtApplied?.();
      hasInitializedRef.current = true;
      return;
    }

    const preset = getViewPreset(viewMode);
    const cluster = activeClusterId ? clusters[activeClusterId] : null;
    const clusterPos = cluster?.position;
    const target = clusterPos
      ? scratchNextTarget.current.set(clusterPos.x, clusterPos.y + CLUSTER_CONTENT_Y + 0.35, clusterPos.z)
      : scratchNextTarget.current.copy(preset.target);
    const offset = scratchOffset.current.copy(preset.position).sub(preset.target);
    const position = scratchNextPosition.current.copy(target).add(offset);
    controls.setLookAt(position.x, position.y, position.z, target.x, target.y, target.z, false);

    hasInitializedRef.current = true;
  }, [activeClusterId, clusters, controlMode, controlsRef, getViewPreset, initialLookAt, onInitialLookAtApplied, viewMode]);

  // Handle camera reset request
  useEffect(() => {
    if (controlMode !== 'camera') return;
    const controls = controlsRef.current;
    if (!cameraResetRequested || !controls) return;

    const preset = getViewPreset(viewMode);
    const cluster = activeClusterId ? clusters[activeClusterId] : null;
    const clusterPos = cluster?.position;
    const target = clusterPos
      ? scratchNextTarget.current.set(clusterPos.x, clusterPos.y + CLUSTER_CONTENT_Y + 0.35, clusterPos.z)
      : scratchNextTarget.current.copy(preset.target);
    const offset = scratchOffset.current.copy(preset.position).sub(preset.target);
    const position = scratchNextPosition.current.copy(target).add(offset);
    controls.setLookAt(position.x, position.y, position.z, target.x, target.y, target.z, true);
    clearCameraReset();
  }, [activeClusterId, cameraResetRequested, clearCameraReset, clusters, controlMode, controlsRef, getViewPreset, viewMode]);

  // Animate when view mode changes (Galaxy ↔ Grid)
  useEffect(() => {
    if (controlMode !== 'camera') return;
    const controls = controlsRef.current;
    if (!controls) return;
    if (prevViewModeRef.current === viewMode) return;

    prevViewModeRef.current = viewMode;

    const preset = getViewPreset(viewMode);
    const cluster = activeClusterId ? clusters[activeClusterId] : null;
    const clusterPos = cluster?.position;
    const target = clusterPos
      ? scratchNextTarget.current.set(clusterPos.x, clusterPos.y + CLUSTER_CONTENT_Y + 0.35, clusterPos.z)
      : scratchNextTarget.current.copy(preset.target);
    const offset = scratchOffset.current.copy(preset.position).sub(preset.target);
    const position = scratchNextPosition.current.copy(target).add(offset);

    controls.setLookAt(position.x, position.y, position.z, target.x, target.y, target.z, true);
  }, [activeClusterId, camera, clusters, controlMode, controlsRef, getViewPreset, viewMode]);

  // Animate when active cluster changes (when no specific item is focused)
  useEffect(() => {
    if (controlMode !== 'camera') return;
    const controls = controlsRef.current;
    if (!controls) return;
    if (!activeClusterId) return;
    if (focusedItem?.id) return;
    if (prevActiveClusterIdRef.current === activeClusterId) return;

    prevActiveClusterIdRef.current = activeClusterId;

    const cluster = clusters[activeClusterId];
    const pos = cluster?.position ?? { x: 0, y: 0, z: 0 };
    const nextTarget = scratchNextTarget.current.set(pos.x, pos.y + CLUSTER_CONTENT_Y + 0.35, pos.z);

    const currentTarget = controls.getTarget(scratchTarget.current, false);
    const offset = scratchOffset.current.copy(camera.position).sub(currentTarget);

    if (offset.lengthSq() <= 1e-4) {
      const preset = getViewPreset(viewMode);
      offset.copy(preset.position).sub(preset.target);
    }

    const nextPosition = scratchNextPosition.current.copy(nextTarget).add(offset);

    controls.setLookAt(
      nextPosition.x,
      nextPosition.y,
      nextPosition.z,
      nextTarget.x,
      nextTarget.y,
      nextTarget.z,
      true
    );
  }, [activeClusterId, camera, clusters, controlMode, controlsRef, focusedItem?.id, getViewPreset, viewMode]);

  // Calculate target position for an item
  const getItemWorldPosition = useCallback(
    (itemId: string): THREE.Vector3 | null => {
      // First check if item is in sprawled positions
      const sprawledPos = sprawledItemPositions.get(itemId);
      if (sprawledPos) {
        return sprawledPos.clone();
      }

      // Otherwise use item's stored position
      const item = items[itemId];
      if (item?.position) {
        return new THREE.Vector3(item.position.x, item.position.y, item.position.z);
      }

      return null;
    },
    [items, sprawledItemPositions]
  );

  // Start animation when focused item changes
  useEffect(() => {
    if (controlMode !== 'camera') return;
    const controls = controlsRef.current;
    if (!controls) return;

    const focusedId = focusedItem?.id ?? null;

    // Only animate when focus changes to a new item
    if (focusedId && focusedId !== prevFocusedIdRef.current) {
      const targetPos = getItemWorldPosition(focusedId);
      if (targetPos) {
        // Preserve the current camera offset so focusing feels natural.
        const currentTarget = controls.getTarget(scratchTarget.current, false);
        const offset = scratchOffset.current.copy(camera.position).sub(currentTarget);

        // Camera should be at focusDistance from the item, maintaining Y but offset in Z
        const nextTarget = scratchNextTarget.current.copy(targetPos);
        const nextPosition = scratchNextPosition.current.set(
          targetPos.x,
          targetPos.y + focusDistance * 0.8, // Slightly above the item
          targetPos.z + focusDistance // In front of the item
        );

        // If the current offset is non-trivial, prefer it (keeps continuity when user has orbited).
        if (offset.lengthSq() > 1e-4) {
          nextPosition.copy(nextTarget).add(offset);
        }

        controls.setLookAt(
          nextPosition.x,
          nextPosition.y,
          nextPosition.z,
          nextTarget.x,
          nextTarget.y,
          nextTarget.z,
          true
        );
      }
    }

    prevFocusedIdRef.current = focusedId;
  }, [focusedItem, camera, controlMode, controlsRef, getItemWorldPosition, focusDistance]);

  return null;
}

// -----------------------------------------------------------------------------
// Component Types
// -----------------------------------------------------------------------------

export interface SelectionModifiers {
  shiftKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
}

export interface NexusCanvasProps {
  /** Camera preset / interaction mode */
  viewMode?: 'galaxy' | 'grid';
  /** Whether the quantum field is visible (true = always visible, false = hover only) */
  fieldVisible?: boolean;
  onItemSelect?: (id: string | null, modifiers?: SelectionModifiers) => void;
  onItemDoubleClick?: (id: string) => void;
  onItemRightClick?: (id: string, event: MouseEvent) => void;
  /** Callback when an item is focused (camera snaps to it) */
  onItemFocus?: (id: string | null) => void;
}

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export function NexusCanvas({
  viewMode = 'galaxy',
  fieldVisible = true,
  onItemSelect,
  onItemDoubleClick,
  onItemRightClick,
  onItemFocus: _onItemFocus, // Available for external focus change notification
}: NexusCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<CameraControlsType | null>(null);
  const [controlMode, setControlMode] = useState<'camera' | 'explore'>('camera');
  const controlModeRef = useRef(controlMode);

  const activeClusterId = useNexusStore((s) => s.activeClusterId);
  const clusters = useNexusClusters();

  const explorerPoseRef = useRef<NexusExplorerPose | null>(null);
  const explorerSpawnRef = useRef<NexusExplorerSpawn | null>(null);
  const [initialCameraLookAt, setInitialCameraLookAt] = useState<{
    position: [number, number, number];
    target: [number, number, number];
  } | null>(null);

  const [autopilotDialogue, setAutopilotDialogue] = useState<{
    clusterId: string;
    startedAt: number;
    phase: 'enroute' | 'arrived';
  } | null>(null);
  const autopilotDialogueRef = useRef<typeof autopilotDialogue>(autopilotDialogue);
  const prevActiveClusterIdRef = useRef<string | null>(activeClusterId);
  const hideAutopilotTimeoutRef = useRef<number | null>(null);

  const exploreSpawnScratch = useRef({
    target: new THREE.Vector3(),
    position: new THREE.Vector3(),
    forward: new THREE.Vector3(),
  });

  useEffect(() => {
    controlModeRef.current = controlMode;
  }, [controlMode]);

  useEffect(() => {
    autopilotDialogueRef.current = autopilotDialogue;
  }, [autopilotDialogue]);

  useEffect(() => {
    if (controlMode !== 'camera') {
      setAutopilotDialogue(null);
      prevActiveClusterIdRef.current = activeClusterId;
      return;
    }
    if (!activeClusterId) return;
    if (prevActiveClusterIdRef.current === activeClusterId) return;

    prevActiveClusterIdRef.current = activeClusterId;

    if (hideAutopilotTimeoutRef.current) {
      window.clearTimeout(hideAutopilotTimeoutRef.current);
      hideAutopilotTimeoutRef.current = null;
    }

    setAutopilotDialogue({
      clusterId: activeClusterId,
      startedAt: Date.now(),
      phase: 'enroute',
    });
  }, [activeClusterId, controlMode]);

  useEffect(() => {
    if (controlMode !== 'camera') return;

    let disposed = false;
    let rafId: number | null = null;
    let detach: (() => void) | null = null;

    const tryAttach = () => {
      if (disposed) return;
      const controls = controlsRef.current;
      if (!controls) {
        rafId = window.requestAnimationFrame(tryAttach);
        return;
      }

      const onRest = () => {
        const current = autopilotDialogueRef.current;
        if (!current) return;
        setAutopilotDialogue((prev) => (prev ? { ...prev, phase: 'arrived' } : prev));
        if (hideAutopilotTimeoutRef.current) window.clearTimeout(hideAutopilotTimeoutRef.current);
        hideAutopilotTimeoutRef.current = window.setTimeout(() => {
          setAutopilotDialogue(null);
        }, 700);
      };

      const onControlStart = () => {
        if (hideAutopilotTimeoutRef.current) window.clearTimeout(hideAutopilotTimeoutRef.current);
        hideAutopilotTimeoutRef.current = null;
        setAutopilotDialogue(null);
      };

      controls.addEventListener('rest', onRest);
      controls.addEventListener('controlstart', onControlStart);

      detach = () => {
        controls.removeEventListener('rest', onRest);
        controls.removeEventListener('controlstart', onControlStart);
      };
    };

    tryAttach();

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (hideAutopilotTimeoutRef.current) window.clearTimeout(hideAutopilotTimeoutRef.current);
      hideAutopilotTimeoutRef.current = null;
      detach?.();
    };
  }, [controlMode]);

  // Lazy initialization of field bus
  const fieldBusRef = useRef<QuantumField.FieldBus | null>(null);
  const getFieldBus = useCallback(() => {
    if (!fieldBusRef.current) {
      fieldBusRef.current = QuantumField.createFieldBus(NEXUS_FIELD_CONFIG);
    }
    return fieldBusRef.current;
  }, []);

  // Merged config for field rendering - adjust visibility based on toggle
  const fieldConfig = useMemo(() => ({
    ...QuantumField.DEFAULT_FIELD_CONFIG,
    ...NEXUS_FIELD_CONFIG,
    // When field is visible: high base visibility for clean hex micro grid
    // When field is hidden: minimal visibility
    baseVisibility: fieldVisible ? 0.65 : 0.02,
    microGridStrength: fieldVisible ? 0.9 : 0.05,
    // Keep copper (macro grid) always off
    copperStrength: 0.0,
    // No hover reveal effects
    revealStrength: 0.0,
    lensEnabled: false,
    accentIntensity: fieldVisible ? 0.45 : 0.1,
  }), [fieldVisible]);

  // ---------------------------------------------------------------------------
  // Activity-Responsive Field Behavior
  // ---------------------------------------------------------------------------
  // The field responds to workspace activity by emitting bursts when items
  // change state. This creates a living, breathing substrate that reflects
  // the pulse of the workspace.

  const items = useNexusItems();
  const prevItemStatesRef = useRef<Record<string, string>>({});

  // Emit field bursts when items change status
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    // Check for status changes
    Object.values(items).forEach((item) => {
      const prevStatus = prevItemStatesRef.current[item.id];
      const currentStatus = item.status;

      if (prevStatus && prevStatus !== currentStatus) {
        const bus = getFieldBus();

        // Determine burst characteristics based on status change
        if (currentStatus === 'error') {
          // Error: strong red-tinted burst (the field will use its accent color)
          bus.emit({
            kind: 'burst',
            id: `nexus-activity-${item.id}`,
            clientX: centerX + (Math.random() - 0.5) * rect.width * 0.6,
            clientY: centerY + (Math.random() - 0.5) * rect.height * 0.6,
            amplitude: 0.8,
            radius: 0.12,
            ts: Date.now(),
          });
        } else if (currentStatus === 'active' || currentStatus === 'running') {
          // Activation: moderate burst
          bus.emit({
            kind: 'burst',
            id: `nexus-activity-${item.id}`,
            clientX: centerX + (Math.random() - 0.5) * rect.width * 0.5,
            clientY: centerY + (Math.random() - 0.5) * rect.height * 0.5,
            amplitude: 0.4,
            radius: 0.08,
            ts: Date.now(),
          });
        } else if (prevStatus === 'running' && currentStatus === 'idle') {
          // Completion: gentle settling burst
          bus.emit({
            kind: 'burst',
            id: `nexus-activity-${item.id}`,
            clientX: centerX + (Math.random() - 0.5) * rect.width * 0.4,
            clientY: centerY + (Math.random() - 0.5) * rect.height * 0.4,
            amplitude: 0.25,
            radius: 0.06,
            ts: Date.now(),
          });
        }
      }

      prevItemStatesRef.current[item.id] = currentStatus;
    });
  }, [items, getFieldBus]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.code !== 'KeyE') return;
      const el = event.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;

      const currentMode = controlModeRef.current;
      if (currentMode === 'camera') {
        const controls = controlsRef.current;
        if (controls) {
          const scratch = exploreSpawnScratch.current;
          const target = controls.getTarget(scratch.target, false);
          const position = controls.getPosition(scratch.position, false);
          const forward = scratch.forward.copy(target).sub(position);
          forward.y = 0;
          if (forward.lengthSq() <= 1e-6) forward.set(0, 0, -1);
          forward.normalize();

          explorerSpawnRef.current = {
            position: [target.x, Math.max(1.2, target.y + 1.2), target.z],
            heading: Math.atan2(forward.x, forward.z),
          };
        }

        setControlMode('explore');
        return;
      }

      const pose = explorerPoseRef.current;
      if (pose) {
        setInitialCameraLookAt({ position: pose.cameraPosition, target: pose.targetPosition });
      }
      setControlMode('camera');
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <Container ref={containerRef}>
      <CanvasWrapper>
        <Canvas
          camera={{
            position:
              viewMode === 'grid'
                ? [GRID_CAMERA_POSITION.x, GRID_CAMERA_POSITION.y, GRID_CAMERA_POSITION.z]
                : [GALAXY_CAMERA_POSITION.x, GALAXY_CAMERA_POSITION.y, GALAXY_CAMERA_POSITION.z],
            fov: 45,
            near: 0.1,
            far: 1000
          }}
          dpr={[1, 2]}
          gl={{ antialias: true, alpha: false }}
          style={{ background: '#030308' }}
        >
          <Suspense fallback={null}>
            {/* Quantum field floor (world-anchored ground plane) */}
            <FieldFloor bus={getFieldBus()} config={fieldConfig} />
            <NexusClusterFieldAnchors bus={getFieldBus()} planeY={FIELD_FLOOR_Y} />

            {/* Scene content with clusters, nodes, connections - floating above the field */}
            <group position={[0, 0, 0]}>
              <SceneContent
                viewMode={viewMode}
                controlMode={controlMode}
                onItemSelect={onItemSelect}
                onItemDoubleClick={onItemDoubleClick}
                onItemRightClick={onItemRightClick}
                controlsRef={controlsRef}
                initialCameraLookAt={initialCameraLookAt}
                onInitialCameraLookAtApplied={() => setInitialCameraLookAt(null)}
              />
            </group>

            {/* Camera controls - orbit enabled with pitch constraints */}
            {controlMode === 'explore' ? (
              <NexusExplorer spawn={explorerSpawnRef.current} poseRef={explorerPoseRef} />
            ) : (
              <CameraControls
                ref={controlsRef}
                enabled
                minDistance={14}
                maxDistance={42}
                // Guided vision constraints (no 360 orbit)
                minAzimuthAngle={viewMode === 'galaxy' ? -Math.PI * 0.35 : 0}
                maxAzimuthAngle={viewMode === 'galaxy' ? Math.PI * 0.35 : 0}
                // Pitch constraints to prevent disorienting angles
                minPolarAngle={viewMode === 'grid' ? Math.PI * 0.15 : Math.PI * 0.28}
                maxPolarAngle={viewMode === 'grid' ? Math.PI * 0.35 : Math.PI * 0.5}
                smoothTime={0.18}
                draggingSmoothTime={0.12}
                dollyToCursor
                dollySpeed={0.5}
                azimuthRotateSpeed={0.5}
                polarRotateSpeed={0.5}
                mouseButtons={{
                  left: viewMode === 'galaxy' ? CameraControlsImpl.ACTION.ROTATE : CameraControlsImpl.ACTION.NONE,
                  middle: CameraControlsImpl.ACTION.NONE,
                  right: CameraControlsImpl.ACTION.NONE,
                  wheel: CameraControlsImpl.ACTION.DOLLY,
                }}
                touches={{
                  one: viewMode === 'galaxy' ? CameraControlsImpl.ACTION.TOUCH_ROTATE : CameraControlsImpl.ACTION.NONE,
                  two: CameraControlsImpl.ACTION.TOUCH_DOLLY,
                  three: CameraControlsImpl.ACTION.NONE,
                }}
              />
            )}
          </Suspense>
        </Canvas>
      </CanvasWrapper>

      {autopilotDialogue && controlMode === 'camera' && (
        <AutopilotOverlay>
          <AutopilotCard>
            <AutopilotHeader>
              <AutopilotTitle>GLYPH EXPLORER</AutopilotTitle>
              <AutopilotTag>{autopilotDialogue.phase === 'arrived' ? 'DOCKED' : 'ENROUTE'}</AutopilotTag>
            </AutopilotHeader>
            <AutopilotLine $delayMs={0}>
              Target: {clusters[autopilotDialogue.clusterId]?.name ?? autopilotDialogue.clusterId}
            </AutopilotLine>
            <AutopilotLine $delayMs={120}>Plotting approach vector…</AutopilotLine>
            <AutopilotLine $delayMs={260}>Sampling cluster topology…</AutopilotLine>
            <AutopilotLine $delayMs={420}>Precomputing sprawl layout…</AutopilotLine>
          </AutopilotCard>
        </AutopilotOverlay>
      )}
    </Container>
  );
}
