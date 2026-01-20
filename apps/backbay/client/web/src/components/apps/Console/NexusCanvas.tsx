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

import { Canvas, useThree, useFrame, ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import React, { Suspense, useCallback, useEffect, useMemo, useRef } from 'react';
import styled from 'styled-components';
import * as THREE from 'three';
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

// Sprawl area - centered in world space at origin level
// Items rise upward from Y=0 to stay visible with the camera angle
const SPRAWL_CENTER_X = 0;  // Center of workspace
const SPRAWL_CENTER_Y = 0;  // At origin level (items stack upward from here)
const SPRAWL_CENTER_Z = 0;

// Quantum field "floor" height (world units)
const FIELD_FLOOR_Y = -6;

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
  onItemSelect?: (id: string | null, modifiers?: SelectionModifiers) => void;
  onItemDoubleClick?: (id: string) => void;
  onItemRightClick?: (id: string, event: MouseEvent) => void;
  /** Ref to OrbitControls for camera animation */
  controlsRef: { current: { target: THREE.Vector3; update: () => void } | null };
}

function SceneContent({ viewMode, onItemSelect, onItemDoubleClick, onItemRightClick, controlsRef }: SceneContentProps) {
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

      // Calculate positions using the same layout system as SprawledItems.
      // Layout runs at base layerIndex=0; stacking is applied separately.
      const layoutResult = calculateLayout(
        toLayoutItems(clusterItems),
        cluster.layoutMode || layoutMode,
        0,
        { spacing: 2.5, centerX: SPRAWL_CENTER_X, centerY: SPRAWL_CENTER_Y, centerZ: SPRAWL_CENTER_Z }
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
    (clusterId: string) => {
      // The carousel will auto-sprawl via setActiveCluster
      // This callback is for additional handling if needed
    },
    []
  );

  return (
    <>
      {/* Background plane for deselection */}
      <BackgroundPlane onClick={handleBackgroundClick} />

      {/* Cluster Carousel - camera-relative left-edge semicircle (kept out of the main workspace) */}
      <CameraRelativeShelf xOffset={-7} yOffset={-0.5} zOffset={-18}>
        <ClusterCarousel onClusterClick={handleCarouselClusterClick} />
      </CameraRelativeShelf>

      {/* Render sprawled items for each sprawled cluster */}
      {sprawlStack.map((clusterId, layerIndex) => {
        const cluster = clusters[clusterId];
        if (!cluster) return null;

        const clusterItems = cluster.items
          .map((id) => items[id])
          .filter(Boolean);

        const isTopLayer = layerIndex === sprawlStack.length - 1;
        // Sprawl area center (centered in workspace, above shelf)
        const clusterCenter = new THREE.Vector3(SPRAWL_CENTER_X, SPRAWL_CENTER_Y, SPRAWL_CENTER_Z);

        return (
          <SprawledItems
            key={`sprawl-${clusterId}`}
            clusterId={clusterId}
            items={clusterItems}
            layerIndex={layerIndex}
            totalLayers={sprawlStack.length}
            isActive={isTopLayer}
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
        <NexusNode
          key={item.id}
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
          onClick={(modifiers) => handleNodeClick(item.id, modifiers)}
          onDoubleClick={() => handleNodeDoubleClick(item.id)}
          onPointerOver={() => setHovered(item.id)}
          onPointerOut={() => setHovered(null)}
          onContextMenu={(e) => handleNodeContextMenu(item.id, e)}
        />
      ))}

      {/* Render connections */}
      <NexusConnections
        connections={connectionsData}
        highlightedItemId={hoveredId || (selectedIds.length === 1 ? selectedIds[0] : null)}
      />

      {/* Camera controller for animating to focused items */}
      <CameraController
        viewMode={viewMode}
        controlsRef={controlsRef}
        sprawledItemPositions={sprawledItemPositions}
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
  controlsRef: { current: { target: THREE.Vector3; update: () => void } | null };
}

function FieldFloor({ bus, config, controlsRef }: FieldFloorProps) {
  const groupRef = useRef<THREE.Group>(null);

  // Keep the field centered under the current camera target so it stays in view
  // even when the camera focuses different items/clusters.
  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;

    const target = controlsRef.current?.target;
    group.position.set(target?.x ?? 0, FIELD_FLOOR_Y, target?.z ?? 0);
  });

  return (
    <group ref={groupRef} rotation={[-Math.PI / 2, 0, 0]} scale={[30, 30, 1]}>
      <QuantumField.PcbField bus={bus} config={config} />
    </group>
  );
}

// -----------------------------------------------------------------------------
// Camera Controller - Animates camera to focused item
// -----------------------------------------------------------------------------

interface CameraControllerProps {
  viewMode: 'galaxy' | 'grid';
  /** Reference to OrbitControls for target manipulation */
  controlsRef: { current: { target: THREE.Vector3; update: () => void } | null };
  /** Map of item IDs to their sprawled positions */
  sprawledItemPositions: Map<string, THREE.Vector3>;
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
  controlsRef,
  sprawledItemPositions,
  animationDuration = 0.5,
  focusDistance = 5,
}: CameraControllerProps) {
  const { camera } = useThree();
  const focusedItem = useFocusedItem();
  const items = useNexusItems();
  const cameraResetRequested = useCameraResetRequested();
  const clearCameraReset = useNexusStore((s) => s.clearCameraReset);

  // Animation state
  const animatingRef = useRef(false);
  const animationStartTimeRef = useRef(0);
  const startPositionRef = useRef(new THREE.Vector3());
  const startTargetRef = useRef(new THREE.Vector3());
  const endPositionRef = useRef(new THREE.Vector3());
  const endTargetRef = useRef(new THREE.Vector3());
  const prevFocusedIdRef = useRef<string | null>(null);
  const prevViewModeRef = useRef<'galaxy' | 'grid'>(viewMode);

  const getViewPreset = useCallback((mode: 'galaxy' | 'grid') => {
    return mode === 'grid'
      ? { position: GRID_CAMERA_POSITION, target: GRID_CAMERA_TARGET }
      : { position: GALAXY_CAMERA_POSITION, target: GALAXY_CAMERA_TARGET };
  }, []);

  // Handle camera reset request
  useEffect(() => {
    if (cameraResetRequested && controlsRef.current) {
      // Start animation to default position
      animatingRef.current = true;
      animationStartTimeRef.current = -1;

      startPositionRef.current.copy(camera.position);
      startTargetRef.current.copy(controlsRef.current.target);

      const preset = getViewPreset(viewMode);
      endPositionRef.current.copy(preset.position);
      endTargetRef.current.copy(preset.target);

      // Clear the request
      clearCameraReset();
    }
  }, [cameraResetRequested, camera, controlsRef, clearCameraReset, getViewPreset, viewMode]);

  // Animate when view mode changes (Galaxy ↔ Grid)
  useEffect(() => {
    if (!controlsRef.current) return;
    if (prevViewModeRef.current === viewMode) return;

    prevViewModeRef.current = viewMode;

    animatingRef.current = true;
    animationStartTimeRef.current = -1;

    startPositionRef.current.copy(camera.position);
    startTargetRef.current.copy(controlsRef.current.target);

    const preset = getViewPreset(viewMode);
    endPositionRef.current.copy(preset.position);
    endTargetRef.current.copy(preset.target);
  }, [camera, controlsRef, getViewPreset, viewMode]);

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
    if (!controlsRef.current) return;

    const focusedId = focusedItem?.id ?? null;

    // Only animate when focus changes to a new item
    if (focusedId && focusedId !== prevFocusedIdRef.current) {
      const targetPos = getItemWorldPosition(focusedId);
      if (targetPos) {
        // Start animation
        animatingRef.current = true;
        animationStartTimeRef.current = -1; // Will be set on first frame

        // Store start positions
        startPositionRef.current.copy(camera.position);
        startTargetRef.current.copy(controlsRef.current.target);

        // Calculate end positions
        // Camera should be at focusDistance from the item, maintaining Y but offset in Z
        endTargetRef.current.copy(targetPos);
        endPositionRef.current.set(
          targetPos.x,
          targetPos.y + focusDistance * 0.8, // Slightly above the item
          targetPos.z + focusDistance // In front of the item
        );
      }
    }

    prevFocusedIdRef.current = focusedId;
  }, [focusedItem, camera, controlsRef, getItemWorldPosition, focusDistance]);

  // Animation loop
  useFrame(({ clock }) => {
    if (!animatingRef.current || !controlsRef.current) return;

    // Initialize start time on first frame
    if (animationStartTimeRef.current < 0) {
      animationStartTimeRef.current = clock.elapsedTime;
    }

    const elapsed = clock.elapsedTime - animationStartTimeRef.current;
    const progress = Math.min(elapsed / animationDuration, 1);

    // Smooth damp easing: cubic-bezier(0.4, 0, 0.2, 1) approximation
    // Using smooth step with slight overshoot
    const eased =
      progress < 0.5
        ? 4 * progress * progress * progress
        : 1 - Math.pow(-2 * progress + 2, 3) / 2;

    // Interpolate camera position
    camera.position.lerpVectors(
      startPositionRef.current,
      endPositionRef.current,
      eased
    );

    // Interpolate controls target
    controlsRef.current.target.lerpVectors(
      startTargetRef.current,
      endTargetRef.current,
      eased
    );

    // Update controls
    controlsRef.current.update();

    // End animation
    if (progress >= 1) {
      animatingRef.current = false;
    }
  });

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
  const controlsRef = useRef<{ target: THREE.Vector3; update: () => void } | null>(null);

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
            {/* Quantum field floor (large + always under camera target) */}
            <FieldFloor bus={getFieldBus()} config={fieldConfig} controlsRef={controlsRef} />

            {/* Scene content with clusters, nodes, connections - floating above the field */}
            <group position={[0, 0, 0]}>
              <SceneContent
                viewMode={viewMode}
                onItemSelect={onItemSelect}
                onItemDoubleClick={onItemDoubleClick}
                onItemRightClick={onItemRightClick}
                controlsRef={controlsRef}
              />
            </group>

            {/* Camera controls - orbit enabled with pitch constraints */}
            <OrbitControls
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              ref={controlsRef as unknown as React.RefObject<any>}
              enablePan={false}
              enableZoom={true}
              enableRotate={viewMode === 'galaxy'}
              minDistance={14}
              maxDistance={42}
              // Guided vision constraints (no 360 orbit)
              minAzimuthAngle={viewMode === 'galaxy' ? -Math.PI * 0.35 : undefined}
              maxAzimuthAngle={viewMode === 'galaxy' ? Math.PI * 0.35 : undefined}
              // Pitch constraints to prevent disorienting angles
              minPolarAngle={viewMode === 'grid' ? Math.PI * 0.15 : Math.PI * 0.28}
              maxPolarAngle={viewMode === 'grid' ? Math.PI * 0.35 : Math.PI * 0.5}
              zoomSpeed={0.5}
              rotateSpeed={0.5}
              target={[0, 0, 0]} // Look at center of shelf
            />
          </Suspense>
        </Canvas>
      </CanvasWrapper>
    </Container>
  );
}
