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
  useActiveClusterId,
} from '@/state/nexusStore';
import { NexusCluster } from './NexusCluster';
import { NexusNode } from './NexusNode';
import { NexusConnections } from './NexusConnection';
import { SprawledItems } from './SprawledItems';
import { ClusterCarousel } from './ClusterCarousel';
import { calculateSprawlPositions } from './layouts/gridSnap';

// Layer stacking constants (must match SprawledItems.tsx)
const LAYER_Y_OFFSET = 4;

// Sprawl area offset - items sprawl to the right of the carousel
const SPRAWL_CENTER_X = 4; // Center of sprawl area (right side of viewport)
const SPRAWL_CENTER_Z = 0;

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

function toTuple(pos?: { x: number; y: number; z: number }): [number, number, number] {
  return pos ? [pos.x, pos.y, pos.z] : [0, 0, 0];
}

// -----------------------------------------------------------------------------
// Scene Content (inside Canvas)
// -----------------------------------------------------------------------------

interface SceneContentProps {
  onItemSelect?: (id: string | null, modifiers?: SelectionModifiers) => void;
  onItemDoubleClick?: (id: string) => void;
  onItemRightClick?: (id: string, event: MouseEvent) => void;
  /** Ref to OrbitControls for camera animation */
  controlsRef: { current: { target: THREE.Vector3; update: () => void } | null };
}

function SceneContent({ onItemSelect, onItemDoubleClick, onItemRightClick, controlsRef }: SceneContentProps) {
  const items = useNexusItems();
  const clusters = useNexusClusters();
  const selectedIds = useNexusStore((s) => s.selectedIds);
  const hoveredId = useNexusStore((s) => s.hoveredId);
  const focusedItemId = useNexusStore((s) => s.focusedItemId);
  const sprawlStack = useSprawlStack();
  const layoutMode = useGlobalLayoutMode();
  const activeClusterId = useActiveClusterId();
  const { setHovered, setSelected, toggleClusterExpanded, sprawlCluster, collapseCluster, focusItem, setActiveCluster } = useNexusStore();

  const itemsArray = useMemo(() => Object.values(items), [items]);
  const clustersArray = useMemo(() => Object.values(clusters), [clusters]);

  // Whether we're in sprawl view (at least one cluster is sprawled)
  const isSprawlView = sprawlStack.length > 0;

  // Calculate dimmed positions for non-sprawled clusters
  // They move to edges based on their original position
  const dimmedPositions = useMemo(() => {
    const positions: Record<string, [number, number, number]> = {};

    if (!isSprawlView) return positions;

    clustersArray.forEach((cluster) => {
      if (sprawlStack.includes(cluster.id)) return; // Skip sprawled clusters

      const origX = cluster.position?.x ?? 0;
      const origZ = cluster.position?.z ?? 0;

      // Move to edge based on original position
      // Left clusters go further left, right clusters go further right
      const edgeX = origX < 0 ? -16 : 16;
      const edgeY = 0;
      const edgeZ = origZ < 0 ? -6 : 6;

      positions[cluster.id] = [edgeX, edgeY, edgeZ];
    });

    return positions;
  }, [clustersArray, isSprawlView, sprawlStack]);

  // Get items not in any cluster (floating)
  const floatingItems = useMemo(() => {
    return itemsArray.filter((item) => !item.clusterId);
  }, [itemsArray]);

  // Calculate sprawled item positions for each layer
  const sprawledItemPositions = useMemo(() => {
    const positions = new Map<string, THREE.Vector3>();

    sprawlStack.forEach((clusterId, layerIndex) => {
      const cluster = clusters[clusterId];
      if (!cluster) return;

      // Calculate grid positions for this layer's items (offset to right side)
      const gridPositions = calculateSprawlPositions(
        cluster.items,
        layerIndex,
        { spacing: 2.5, centerX: SPRAWL_CENTER_X, centerZ: SPRAWL_CENTER_Z }
      );

      // Calculate Y offset based on layers above this one
      const totalLayers = sprawlStack.length;
      const layersAbove = totalLayers - 1 - layerIndex;
      const yOffset = layersAbove * LAYER_Y_OFFSET;

      // Store positions with layer offset applied
      cluster.items.forEach((itemId) => {
        const gridPos = gridPositions.get(itemId);
        if (gridPos) {
          positions.set(
            itemId,
            new THREE.Vector3(gridPos.x, gridPos.y + yOffset, gridPos.z)
          );
        }
      });
    });

    return positions;
  }, [sprawlStack, clusters]);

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
    const item = items[id];

    // Pass modifiers to parent for multi-select handling
    onItemSelect?.(id, modifiers);

    // Only focus on simple click (no modifiers) for leaf nodes
    const hasModifiers = modifiers && (modifiers.shiftKey || modifiers.metaKey || modifiers.ctrlKey);
    if (!hasModifiers && item && (item.isLeaf !== false)) {
      focusItem(id);
    }
  }, [onItemSelect, items, focusItem]);

  const handleNodeDoubleClick = useCallback((id: string) => {
    onItemDoubleClick?.(id);
  }, [onItemDoubleClick]);

  const handleNodeContextMenu = useCallback((id: string, e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onItemRightClick?.(id, e.nativeEvent);
  }, [onItemRightClick]);

  const handleBackgroundClick = useCallback(() => {
    setSelected([]);
    onItemSelect?.(null);
  }, [setSelected, onItemSelect]);

  // Handle cluster click - sprawl if not sprawled, collapse if sprawled
  const handleClusterClick = useCallback(
    (clusterId: string) => {
      const cluster = clusters[clusterId];
      if (!cluster) return;

      if (cluster.sprawled) {
        // If clicking the sprawled cluster, collapse it
        collapseCluster(clusterId);
      } else if (sprawlStack.length > 0 && !sprawlStack.includes(clusterId)) {
        // Clicking a dimmed cluster adds it as a new layer
        sprawlCluster(clusterId);
      } else {
        // Normal click - sprawl the cluster
        sprawlCluster(clusterId);
      }
    },
    [clusters, sprawlStack, sprawlCluster, collapseCluster]
  );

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

      {/* Cluster Carousel on left side */}
      <ClusterCarousel onClusterClick={handleCarouselClusterClick} />

      {/* Render sprawled items for each sprawled cluster */}
      {sprawlStack.map((clusterId, layerIndex) => {
        const cluster = clusters[clusterId];
        if (!cluster) return null;

        const clusterItems = cluster.items
          .map((id) => items[id])
          .filter(Boolean);

        const isTopLayer = layerIndex === sprawlStack.length - 1;
        // Sprawl area center (right side of viewport, away from carousel)
        const clusterCenter = new THREE.Vector3(SPRAWL_CENTER_X, 0, SPRAWL_CENTER_Z);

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
            onItemDoubleClick={(id) => onItemDoubleClick?.(id)}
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
        controlsRef={controlsRef}
        sprawledItemPositions={sprawledItemPositions}
        animationDuration={0.5}
        focusDistance={5}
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
// Camera Controller - Animates camera to focused item
// -----------------------------------------------------------------------------

interface CameraControllerProps {
  /** Reference to OrbitControls for target manipulation */
  controlsRef: { current: { target: THREE.Vector3; update: () => void } | null };
  /** Map of item IDs to their sprawled positions */
  sprawledItemPositions: Map<string, THREE.Vector3>;
  /** Duration of the camera animation in seconds */
  animationDuration?: number;
  /** Distance from the focused item */
  focusDistance?: number;
}

function CameraController({
  controlsRef,
  sprawledItemPositions,
  animationDuration = 0.5,
  focusDistance = 5,
}: CameraControllerProps) {
  const { camera } = useThree();
  const focusedItem = useFocusedItem();
  const items = useNexusItems();

  // Animation state
  const animatingRef = useRef(false);
  const animationStartTimeRef = useRef(0);
  const startPositionRef = useRef(new THREE.Vector3());
  const startTargetRef = useRef(new THREE.Vector3());
  const endPositionRef = useRef(new THREE.Vector3());
  const endTargetRef = useRef(new THREE.Vector3());
  const prevFocusedIdRef = useRef<string | null>(null);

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
            position: [0, 12, 22], // Above and back for angled desk view
            fov: 45,
            near: 0.1,
            far: 1000
          }}
          dpr={[1, 2]}
          gl={{ antialias: true, alpha: false }}
          style={{ background: '#030308' }}
        >
          <Suspense fallback={null}>
            {/* Tilted quantum field - floor surface receding into distance */}
            {/* Negative X rotation tilts far edge up, like looking at a floor from above */}
            <group
              rotation={[-1.2, 0, 0]}
              position={[0, -6, -15]}
              scale={[5, 5, 1]}
            >
              {/* Ambient energy substrate - infinite floor surface */}
              <QuantumField.PcbField
                bus={getFieldBus()}
                config={fieldConfig}
              />
            </group>

            {/* Scene content with clusters, nodes, connections - floating above the field */}
            <group position={[0, 0, 0]}>
              <SceneContent
                onItemSelect={onItemSelect}
                onItemDoubleClick={onItemDoubleClick}
                onItemRightClick={onItemRightClick}
                controlsRef={controlsRef}
              />
            </group>

            {/* Camera controls - locked to maintain angled desk perspective */}
            <OrbitControls
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              ref={controlsRef as unknown as React.RefObject<any>}
              enablePan={true}
              enableZoom={true}
              enableRotate={false} // Lock rotation to maintain shelf view
              minDistance={15}
              maxDistance={45}
              zoomSpeed={0.5}
              panSpeed={0.8}
              target={[0, 0, 0]} // Look at center of shelf
            />
          </Suspense>
        </Canvas>
      </CanvasWrapper>
    </Container>
  );
}
