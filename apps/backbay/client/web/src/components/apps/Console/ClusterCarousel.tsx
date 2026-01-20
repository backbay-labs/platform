'use client';

/**
 * ClusterCarousel
 *
 * A semicircle carousel on the left edge of the viewport for cluster navigation.
 * The arc bulges outward to the left (convex left), with the active cluster
 * at the 9 o'clock position (horizontal center, leftmost point).
 *
 * Features:
 * - Click any cluster to snap it to active position
 * - Drag to manually rotate the carousel with momentum
 * - Smooth rotation animation (300ms)
 * - Visual hierarchy: active cluster full size, adjacent smaller, peripheral dimmed
 * - Keyboard navigation when focused (up/down arrows)
 * - Right-click context menu for pinning clusters to top/bottom
 * - Long-press (300ms) or Cmd+drag to reorder clusters
 */

import React, { useCallback, useRef, useMemo, useState, useEffect } from 'react';
import { useFrame, useThree, ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import styled from 'styled-components';
import { AnimatePresence, motion } from 'motion/react';
import {
  useNexusStore,
  useCarouselClusters,
  useActiveClusterId,
  useKeyboardHighlightedId,
  useCarouselFocused,
  useNexusItems,
  usePinnedClusters,
  useClusterOrder,
} from '@/state/nexusStore';
import { NexusCluster } from './NexusCluster';

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

// Arc configuration - semicircle on left side, bulging left
const ARC_RADIUS = 6; // Distance from center to clusters (smaller for tighter grouping)
const ARC_CENTER_X = -8; // X position of arc center (left side but visible)
const ARC_CENTER_Z = 0; // Z position of arc center
const ARC_CENTER_Y = 0; // Y position (vertical center)
// Arc spans from top (-Z) to bottom (+Z), bulging left (-X)
const ARC_START_ANGLE = -Math.PI / 2; // Top of arc (12 o'clock)
const ARC_END_ANGLE = Math.PI / 2; // Bottom of arc (6 o'clock)
const ARC_SPAN = ARC_END_ANGLE - ARC_START_ANGLE; // 180° = π radians

// Visual hierarchy
const ACTIVE_SCALE = 1.0;
const ADJACENT_SCALE = 0.85;
const PERIPHERAL_SCALE = 0.7;
const ACTIVE_OPACITY = 1.0;
const ADJACENT_OPACITY = 0.85;
const PERIPHERAL_OPACITY = 0.5;

// Animation
const ROTATION_SPEED = 8; // Higher = faster snap animation

// Drag interaction
const DRAG_THRESHOLD = 5; // Pixels before drag starts
const DRAG_SENSITIVITY = 0.005; // Radians per pixel of drag
const VELOCITY_DAMPING = 0.95; // Velocity multiplier per frame (momentum decay)
const VELOCITY_THRESHOLD = 0.0001; // Minimum velocity before snapping

// Reorder interaction
const LONG_PRESS_DELAY = 300; // ms before entering reorder mode
const REORDER_SLOT_HEIGHT = 80; // Approximate visual height per slot for reorder calculations

// Hover tooltip
const HOVER_TOOLTIP_DELAY = 500; // ms before showing tooltip

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

interface CarouselSlot {
  clusterId: string;
  angle: number; // Angle on the arc (radians)
  position: THREE.Vector3;
  scale: number;
  opacity: number;
  isActive: boolean;
  isPinned: boolean;
  pinnedPosition?: 'top' | 'bottom';
  distanceFromActive: number;
}

interface DragState {
  isDragging: boolean;
  hasDragStarted: boolean; // True once drag threshold exceeded
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  velocity: number; // Angular velocity in radians per frame
}

interface ReorderState {
  isReordering: boolean;
  draggedClusterId: string | null;
  startY: number;
  currentY: number;
  originalIndex: number;
  targetIndex: number;
}

interface ContextMenuState {
  isOpen: boolean;
  x: number;
  y: number;
  clusterId: string | null;
}

interface ClusterCarouselProps {
  onClusterClick?: (clusterId: string) => void;
}

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const ContextMenuOverlay = styled(motion.div)`
  position: fixed;
  inset: 0;
  z-index: 999998;
`;

const ContextMenuContainer = styled(motion.div)`
  position: fixed;
  min-width: 180px;
  background: rgba(18, 18, 18, 0.95);
  border: 1px solid rgba(212, 168, 75, 0.25);
  backdrop-filter: blur(16px);
  box-shadow:
    0 8px 32px rgba(0, 0, 0, 0.5),
    0 0 1px rgba(212, 168, 75, 0.15);
  padding: 6px;
  z-index: 999999;
  border-radius: 6px;
`;

const MenuItem = styled.button<{ $destructive?: boolean }>`
  width: 100%;
  text-align: left;
  padding: 8px 12px;
  background: transparent;
  border: 0;
  color: ${({ $destructive }) => ($destructive ? '#c45c5c' : '#e0e0e0')};
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  letter-spacing: 0.05em;
  cursor: default;
  border-radius: 3px;
  display: flex;
  align-items: center;
  gap: 10px;
  transition: all 0.1s ease;

  &:hover {
    background: ${({ $destructive }) =>
      $destructive ? 'rgba(196, 92, 92, 0.12)' : 'rgba(212, 168, 75, 0.10)'};
    color: ${({ $destructive }) => ($destructive ? '#d77' : '#f5f5f5')};
  }

  &:disabled {
    opacity: 0.4;
    pointer-events: none;
  }
`;

const MenuItemIcon = styled.span`
  font-size: 14px;
  width: 18px;
  text-align: center;
`;

const MenuSeparator = styled.div`
  height: 1px;
  margin: 5px 8px;
  background: rgba(212, 168, 75, 0.15);
`;

const PinBadgeContainer = styled.div<{ $position: 'top' | 'bottom' }>`
  position: absolute;
  ${({ $position }) => ($position === 'top' ? 'top: -10px;' : 'bottom: -10px;')}
  right: -10px;
  width: 20px;
  height: 20px;
  background: rgba(212, 168, 75, 0.95);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  color: #0a0a0a;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
  z-index: 10;
  pointer-events: none;
`;

const ReorderIndicator = styled(motion.div)`
  position: absolute;
  left: -32px;
  top: 50%;
  transform: translateY(-50%);
  width: 24px;
  height: 24px;
  background: rgba(212, 168, 75, 0.15);
  border: 1px solid rgba(212, 168, 75, 0.5);
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  color: #d4a84b;
  pointer-events: none;
`;

const ClusterWrapper = styled.div<{ $isReordering: boolean; $isBeingDragged: boolean; $isKeyboardHighlighted: boolean }>`
  position: relative;
  transition: ${({ $isReordering, $isBeingDragged }) =>
    $isReordering && !$isBeingDragged ? 'transform 0.2s ease' : 'none'};
  opacity: ${({ $isBeingDragged }) => ($isBeingDragged ? 0.8 : 1)};

  /* Keyboard navigation highlight - dotted border per spec */
  ${({ $isKeyboardHighlighted }) =>
    $isKeyboardHighlighted &&
    `
    &::after {
      content: '';
      position: absolute;
      inset: -4px;
      border: 2px dotted #d4af37;
      border-radius: 8px;
      pointer-events: none;
      animation: pulse-highlight 1.5s ease-in-out infinite;
    }

    @keyframes pulse-highlight {
      0%, 100% { opacity: 0.6; }
      50% { opacity: 1; }
    }
  `}
`;

const TooltipContainer = styled(motion.div)`
  position: absolute;
  left: 100%;
  top: 50%;
  margin-left: 12px;
  transform: translateY(-50%);
  background: rgba(18, 18, 18, 0.95);
  border: 1px solid rgba(212, 168, 75, 0.3);
  border-radius: 6px;
  padding: 8px 12px;
  backdrop-filter: blur(12px);
  white-space: nowrap;
  z-index: 1000;
  pointer-events: none;
`;

const TooltipTitle = styled.div`
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  font-weight: 600;
  color: #f0f0f0;
  letter-spacing: 0.02em;
`;

const TooltipSubtitle = styled.div`
  font-family: 'JetBrains Mono', monospace;
  font-size: 10px;
  color: rgba(212, 168, 75, 0.8);
  margin-top: 2px;
`;

const ScreenReaderOnly = styled.div`
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
`;

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export function ClusterCarousel({ onClusterClick }: ClusterCarouselProps) {
  const clusters = useCarouselClusters();
  const activeClusterId = useActiveClusterId();
  const keyboardHighlightedId = useKeyboardHighlightedId();
  const carouselFocused = useCarouselFocused();
  const items = useNexusItems();
  const selectedIds = useNexusStore((s) => s.selectedIds);
  const hoveredId = useNexusStore((s) => s.hoveredId);
  const pinnedClusters = usePinnedClusters();
  const clusterOrder = useClusterOrder();
  const {
    setActiveCluster,
    setCarouselFocused,
    pinCluster,
    unpinCluster,
    reorderClusters,
  } = useNexusStore();

  // Screen reader announcement state
  const [announcement, setAnnouncement] = useState('');

  // Get canvas for pointer capture
  const { gl } = useThree();

  // Refs for animation
  const groupRef = useRef<THREE.Group>(null);

  // Animated rotation offset (smoothly interpolates toward target)
  const [animatedOffset, setAnimatedOffset] = useState(0);
  const targetOffsetRef = useRef(0);

  // Drag state
  const dragStateRef = useRef<DragState>({
    isDragging: false,
    hasDragStarted: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    velocity: 0,
  });

  // Track if we're in momentum phase (coasting after release)
  const isMomentumRef = useRef(false);

  // Manual offset from drag (added to animated offset during drag/momentum)
  const manualOffsetRef = useRef(0);

  // Context menu state
  const [contextMenu, setContextMenu] = useState<ContextMenuState>({
    isOpen: false,
    x: 0,
    y: 0,
    clusterId: null,
  });

  // Reorder state
  const [reorderState, setReorderState] = useState<ReorderState>({
    isReordering: false,
    draggedClusterId: null,
    startY: 0,
    currentY: 0,
    originalIndex: 0,
    targetIndex: 0,
  });

  // Refs for stable values in event listeners (avoids stale closures)
  const reorderStateRef = useRef(reorderState);
  const clustersLengthRef = useRef(clusters.length);

  // Keep refs in sync with state
  useEffect(() => {
    reorderStateRef.current = reorderState;
  }, [reorderState]);

  useEffect(() => {
    clustersLengthRef.current = clusters.length;
  }, [clusters.length]);

  // Hover tooltip state
  const [hoveredClusterId, setHoveredClusterId] = useState<string | null>(null);
  const [tooltipVisible, setTooltipVisible] = useState(false);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cleanup hover timer on unmount
  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) {
        clearTimeout(hoverTimerRef.current);
      }
    };
  }, []);

  // Long press timer ref
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressStartPosRef = useRef<{ x: number; y: number; clusterId: string; index: number } | null>(null);

  // Calculate the target rotation based on active cluster
  const activeIndex = useMemo(() => {
    if (!activeClusterId) return 0;
    const idx = clusters.findIndex((c) => c.id === activeClusterId);
    return idx >= 0 ? idx : 0;
  }, [clusters, activeClusterId]);

  // Calculate angle per cluster
  const anglePerCluster = useMemo(() => {
    return clusters.length > 1 ? ARC_SPAN / (clusters.length - 1) : 0;
  }, [clusters.length]);

  // Update target offset when active cluster changes
  useEffect(() => {
    targetOffsetRef.current = activeIndex * anglePerCluster;
  }, [activeIndex, anglePerCluster]);

  // Calculate slot positions for each cluster based on current animated rotation
  const slots = useMemo((): CarouselSlot[] => {
    if (clusters.length === 0) return [];

    const anglePerClusterVal = clusters.length > 1
      ? ARC_SPAN / (clusters.length - 1)
      : 0;

    return clusters.map((cluster, index) => {
      // Check if pinned
      const isPinnedTop = pinnedClusters.top === cluster.id;
      const isPinnedBottom = pinnedClusters.bottom === cluster.id;
      const isPinned = isPinnedTop || isPinnedBottom;
      const pinnedPosition = isPinnedTop ? 'top' : isPinnedBottom ? 'bottom' : undefined;

      // Base angle on arc (evenly distributed)
      let baseAngle = ARC_START_ANGLE + index * anglePerClusterVal;

      // Override angle for pinned clusters (they stick to fixed positions)
      if (isPinnedTop) {
        baseAngle = ARC_START_ANGLE; // 12 o'clock
      } else if (isPinnedBottom) {
        baseAngle = ARC_END_ANGLE; // 6 o'clock
      }

      // Apply animated offset to scroll the arc (but not for pinned clusters)
      const angle = isPinned ? baseAngle : baseAngle - animatedOffset;

      // Calculate distance from active position (in terms of index)
      const isActive = cluster.id === activeClusterId;
      const distanceFromActive = Math.abs(index - activeIndex);

      // Calculate visual properties based on distance from active
      let scale = PERIPHERAL_SCALE;
      let opacity = PERIPHERAL_OPACITY;

      if (isActive) {
        scale = ACTIVE_SCALE;
        opacity = ACTIVE_OPACITY;
      } else if (distanceFromActive === 1) {
        scale = ADJACENT_SCALE;
        opacity = ADJACENT_OPACITY;
      }

      // Pinned clusters are always more visible
      if (isPinned && !isActive) {
        opacity = 0.85;
        scale = 0.8;
      }

      // Calculate 3D position on the arc
      // Arc is in XZ plane, bulging left (-X direction)
      const x = ARC_CENTER_X - Math.cos(angle) * ARC_RADIUS; // Bulge left
      const y = ARC_CENTER_Y; // Keep clusters on horizontal plane
      const z = ARC_CENTER_Z + Math.sin(angle) * ARC_RADIUS; // Spread in Z

      return {
        clusterId: cluster.id,
        angle,
        position: new THREE.Vector3(x, y, z),
        scale,
        opacity,
        isActive,
        isPinned,
        pinnedPosition,
        distanceFromActive,
      };
    });
  }, [clusters, activeClusterId, activeIndex, pinnedClusters, animatedOffset]);

  // Handle cluster click (only fires if not dragging or reordering)
  const handleClusterClick = useCallback(
    (clusterId: string) => {
      // Don't trigger click if we were dragging or reordering
      if (dragStateRef.current.hasDragStarted || reorderState.isReordering) return;

      setActiveCluster(clusterId);
      setCarouselFocused(true);
      onClusterClick?.(clusterId);
    },
    [setActiveCluster, setCarouselFocused, onClusterClick, reorderState.isReordering]
  );

  // Handle context menu on cluster
  const handleClusterContextMenu = useCallback(
    (e: React.MouseEvent, clusterId: string) => {
      e.preventDefault();
      e.stopPropagation();
      setContextMenu({
        isOpen: true,
        x: e.clientX,
        y: e.clientY,
        clusterId,
      });
    },
    []
  );

  // Close context menu
  const closeContextMenu = useCallback(() => {
    setContextMenu((prev) => ({ ...prev, isOpen: false }));
  }, []);

  // Handle hover enter - start tooltip timer
  const handleClusterHoverEnter = useCallback((clusterId: string) => {
    setHoveredClusterId(clusterId);
    setTooltipVisible(false);

    // Clear any existing timer
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
    }

    // Start new timer for tooltip
    hoverTimerRef.current = setTimeout(() => {
      setTooltipVisible(true);
    }, HOVER_TOOLTIP_DELAY);
  }, []);

  // Handle hover leave - clear tooltip
  const handleClusterHoverLeave = useCallback(() => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHoveredClusterId(null);
    setTooltipVisible(false);
  }, []);

  // Update screen reader announcement when keyboard highlight changes
  useEffect(() => {
    if (keyboardHighlightedId && carouselFocused) {
      const cluster = clusters.find((c) => c.id === keyboardHighlightedId);
      if (cluster) {
        const index = clusterOrder.indexOf(keyboardHighlightedId);
        const itemCount = cluster.items.length;
        setAnnouncement(
          `${cluster.name}, ${itemCount} item${itemCount !== 1 ? 's' : ''}, ${index + 1} of ${clusterOrder.length}`
        );
      }
    }
  }, [keyboardHighlightedId, carouselFocused, clusters, clusterOrder]);

  // Handle pin to top
  const handlePinTop = useCallback(() => {
    if (contextMenu.clusterId) {
      // If already pinned to bottom, unpin first
      if (pinnedClusters.bottom === contextMenu.clusterId) {
        unpinCluster(contextMenu.clusterId);
      }
      pinCluster(contextMenu.clusterId, 'top');
    }
    closeContextMenu();
  }, [contextMenu.clusterId, pinnedClusters.bottom, pinCluster, unpinCluster, closeContextMenu]);

  // Handle pin to bottom
  const handlePinBottom = useCallback(() => {
    if (contextMenu.clusterId) {
      // If already pinned to top, unpin first
      if (pinnedClusters.top === contextMenu.clusterId) {
        unpinCluster(contextMenu.clusterId);
      }
      pinCluster(contextMenu.clusterId, 'bottom');
    }
    closeContextMenu();
  }, [contextMenu.clusterId, pinnedClusters.top, pinCluster, unpinCluster, closeContextMenu]);

  // Handle unpin
  const handleUnpin = useCallback(() => {
    if (contextMenu.clusterId) {
      unpinCluster(contextMenu.clusterId);
    }
    closeContextMenu();
  }, [contextMenu.clusterId, unpinCluster, closeContextMenu]);

  // Check if a cluster is pinned
  const isClusterPinned = useCallback(
    (clusterId: string | null) => {
      if (!clusterId) return false;
      return pinnedClusters.top === clusterId || pinnedClusters.bottom === clusterId;
    },
    [pinnedClusters]
  );

  // Handle long press start on a cluster (for reordering)
  const handleClusterPointerDown = useCallback(
    (e: React.PointerEvent, clusterId: string, index: number) => {
      // Only handle left mouse button
      if (e.button !== 0) return;

      e.stopPropagation();

      longPressStartPosRef.current = { x: e.clientX, y: e.clientY, clusterId, index };

      // Check if Cmd/Ctrl is held - immediate reorder mode
      if (e.metaKey || e.ctrlKey) {
        setReorderState({
          isReordering: true,
          draggedClusterId: clusterId,
          startY: e.clientY,
          currentY: e.clientY,
          originalIndex: index,
          targetIndex: index,
        });
        return;
      }

      // Start long press timer
      longPressTimerRef.current = setTimeout(() => {
        if (longPressStartPosRef.current) {
          setReorderState({
            isReordering: true,
            draggedClusterId: clusterId,
            startY: longPressStartPosRef.current.y,
            currentY: longPressStartPosRef.current.y,
            originalIndex: index,
            targetIndex: index,
          });
        }
      }, LONG_PRESS_DELAY);
    },
    []
  );

  // Handle pointer move during potential long press or reorder
  const handleClusterPointerMove = useCallback(
    (e: React.PointerEvent) => {
      // If we moved too much, cancel long press
      if (longPressStartPosRef.current && longPressTimerRef.current) {
        const dx = e.clientX - longPressStartPosRef.current.x;
        const dy = e.clientY - longPressStartPosRef.current.y;
        if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
          clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
        }
      }

      // Handle reorder drag
      if (reorderState.isReordering && reorderState.draggedClusterId) {
        const deltaY = e.clientY - reorderState.startY;

        // Calculate target index based on drag distance
        let newTargetIndex = reorderState.originalIndex + Math.round(deltaY / REORDER_SLOT_HEIGHT);
        newTargetIndex = Math.max(0, Math.min(clusters.length - 1, newTargetIndex));

        setReorderState((prev) => ({
          ...prev,
          currentY: e.clientY,
          targetIndex: newTargetIndex,
        }));
      }
    },
    [reorderState, clusters.length]
  );

  // Handle pointer up for reorder
  const handleClusterPointerUp = useCallback(() => {
    // Clear long press timer
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartPosRef.current = null;

    // Commit reorder if in reorder mode
    if (reorderState.isReordering && reorderState.draggedClusterId) {
      if (reorderState.originalIndex !== reorderState.targetIndex) {
        // Build new order
        const newOrder = [...clusterOrder];
        const [removed] = newOrder.splice(reorderState.originalIndex, 1);
        newOrder.splice(reorderState.targetIndex, 0, removed);
        reorderClusters(newOrder);
      }

      setReorderState({
        isReordering: false,
        draggedClusterId: null,
        startY: 0,
        currentY: 0,
        originalIndex: 0,
        targetIndex: 0,
      });
    }
  }, [reorderState, clusterOrder, reorderClusters]);

  // Ref for pointer up handler to avoid recreating on each render
  const handleClusterPointerUpRef = useRef(handleClusterPointerUp);
  useEffect(() => {
    handleClusterPointerUpRef.current = handleClusterPointerUp;
  }, [handleClusterPointerUp]);

  // Global pointer up listener for reorder - only depends on isReordering boolean
  useEffect(() => {
    if (!reorderState.isReordering) return;

    const handleGlobalPointerUp = () => {
      handleClusterPointerUpRef.current();
    };

    const handleGlobalPointerMove = (e: PointerEvent) => {
      // Use refs to avoid stale closure values
      const state = reorderStateRef.current;
      if (state.isReordering && state.draggedClusterId) {
        const deltaY = e.clientY - state.startY;
        let newTargetIndex = state.originalIndex + Math.round(deltaY / REORDER_SLOT_HEIGHT);
        newTargetIndex = Math.max(0, Math.min(clustersLengthRef.current - 1, newTargetIndex));

        setReorderState((prev) => ({
          ...prev,
          currentY: e.clientY,
          targetIndex: newTargetIndex,
        }));
      }
    };

    window.addEventListener('pointerup', handleGlobalPointerUp);
    window.addEventListener('pointermove', handleGlobalPointerMove);
    return () => {
      window.removeEventListener('pointerup', handleGlobalPointerUp);
      window.removeEventListener('pointermove', handleGlobalPointerMove);
    };
  }, [reorderState.isReordering]);

  // Calculate display order based on reorder state
  const getDisplayIndex = useCallback(
    (originalIndex: number) => {
      if (!reorderState.isReordering) return originalIndex;

      const { originalIndex: draggedFrom, targetIndex: draggedTo, draggedClusterId } = reorderState;
      const cluster = clusters[originalIndex];

      if (!cluster || cluster.id === draggedClusterId) {
        return draggedTo;
      }

      if (draggedFrom < draggedTo) {
        if (originalIndex > draggedFrom && originalIndex <= draggedTo) {
          return originalIndex - 1;
        }
      } else if (draggedFrom > draggedTo) {
        if (originalIndex >= draggedTo && originalIndex < draggedFrom) {
          return originalIndex + 1;
        }
      }

      return originalIndex;
    },
    [reorderState, clusters]
  );

  // Find nearest cluster to current rotation and snap to it
  const snapToNearestCluster = useCallback(() => {
    if (clusters.length === 0) return;

    // Total offset including manual drag
    const currentOffset = manualOffsetRef.current + animatedOffset;

    // Calculate which index we're nearest to
    const anglePerClusterVal =
      clusters.length > 1 ? ARC_SPAN / (clusters.length - 1) : 1;

    const nearestIndex = Math.round(currentOffset / anglePerClusterVal);
    const clampedIndex = Math.max(0, Math.min(clusters.length - 1, nearestIndex));

    // Set that cluster as active
    const nearestCluster = clusters[clampedIndex];
    if (nearestCluster) {
      // Reset manual offset and let the animated offset handle it
      manualOffsetRef.current = 0;
      setActiveCluster(nearestCluster.id);
    }
  }, [clusters, animatedOffset, setActiveCluster]);

  // Pointer event handlers for drag
  const handlePointerDown = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      const pointerEvent = event.nativeEvent;
      if (!pointerEvent) return;

      // Stop event propagation to prevent orbit controls from interfering
      event.stopPropagation();

      dragStateRef.current = {
        isDragging: true,
        hasDragStarted: false,
        startX: pointerEvent.clientX,
        startY: pointerEvent.clientY,
        lastX: pointerEvent.clientX,
        lastY: pointerEvent.clientY,
        velocity: 0,
      };

      // Cancel any momentum
      isMomentumRef.current = false;

      // Capture pointer on the canvas
      gl.domElement.setPointerCapture(pointerEvent.pointerId);

      setCarouselFocused(true);
    },
    [gl.domElement, setCarouselFocused]
  );

  const handlePointerMove = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      const pointerEvent = event.nativeEvent;
      if (!pointerEvent || !dragStateRef.current.isDragging) return;

      const { startX, startY, lastY } = dragStateRef.current;
      const currentX = pointerEvent.clientX;
      const currentY = pointerEvent.clientY;

      // Check drag threshold
      if (!dragStateRef.current.hasDragStarted) {
        const distX = Math.abs(currentX - startX);
        const distY = Math.abs(currentY - startY);
        if (Math.sqrt(distX * distX + distY * distY) < DRAG_THRESHOLD) {
          return; // Not yet past threshold
        }
        dragStateRef.current.hasDragStarted = true;
      }

      // Calculate delta (use Y movement for vertical carousel rotation)
      const deltaY = currentY - lastY;

      // Convert pixel delta to angle change
      // Positive deltaY (drag down) = rotate to higher index clusters
      const angleDelta = deltaY * DRAG_SENSITIVITY;

      // Update manual offset
      manualOffsetRef.current += angleDelta;

      // Calculate velocity (angular change per frame, roughly)
      dragStateRef.current.velocity = angleDelta;

      // Update last position
      dragStateRef.current.lastX = currentX;
      dragStateRef.current.lastY = currentY;
    },
    []
  );

  const handlePointerUp = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      const pointerEvent = event.nativeEvent;
      if (!pointerEvent) return;

      const wasDragging = dragStateRef.current.hasDragStarted;
      const velocity = dragStateRef.current.velocity;

      // Release pointer capture
      if (gl.domElement.hasPointerCapture(pointerEvent.pointerId)) {
        gl.domElement.releasePointerCapture(pointerEvent.pointerId);
      }

      // If we had meaningful velocity, enter momentum phase
      if (wasDragging && Math.abs(velocity) > VELOCITY_THRESHOLD) {
        isMomentumRef.current = true;
      } else if (wasDragging) {
        // No momentum, snap immediately
        snapToNearestCluster();
      }

      dragStateRef.current.isDragging = false;
      // Note: hasDragStarted is NOT reset here - it's used to prevent click
      // It will be reset on next pointerDown
    },
    [gl.domElement, snapToNearestCluster]
  );

  const handlePointerCancel = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      if (gl.domElement.hasPointerCapture(event.nativeEvent.pointerId)) {
        gl.domElement.releasePointerCapture(event.nativeEvent.pointerId);
      }

      dragStateRef.current.isDragging = false;
      isMomentumRef.current = false;
      snapToNearestCluster();
    },
    [gl.domElement, snapToNearestCluster]
  );

  // Animate rotation offset toward target, handle momentum and drag
  useFrame((_, delta) => {
    const dragState = dragStateRef.current;

    // Handle momentum phase (after drag release with velocity)
    if (isMomentumRef.current) {
      // Apply velocity to manual offset
      manualOffsetRef.current += dragState.velocity;

      // Apply damping to velocity
      dragState.velocity *= VELOCITY_DAMPING;

      // Check if velocity has dropped below threshold
      if (Math.abs(dragState.velocity) < VELOCITY_THRESHOLD) {
        isMomentumRef.current = false;
        snapToNearestCluster();
      }
      return; // Don't do normal animation during momentum
    }

    // During drag, use manual offset directly (no smooth animation)
    if (dragState.isDragging && dragState.hasDragStarted) {
      // The slots calculation will use animatedOffset, so we update it
      // to include the manual offset during drag
      const effectiveOffset = targetOffsetRef.current + manualOffsetRef.current;
      setAnimatedOffset(effectiveOffset);
      return;
    }

    // Normal animation: smoothly interpolate toward target
    const target = targetOffsetRef.current;
    const diff = target - animatedOffset;

    // Only update if there's a significant difference
    if (Math.abs(diff) > 0.001) {
      // Smooth interpolation with speed factor
      const newOffset = animatedOffset + diff * Math.min(delta * ROTATION_SPEED, 1);
      setAnimatedOffset(newOffset);
    } else if (animatedOffset !== target) {
      // Snap to target when close enough
      setAnimatedOffset(target);
    }
  });

  // Handle background click to focus carousel
  const handleBackgroundClick = useCallback(() => {
    setCarouselFocused(true);
  }, [setCarouselFocused]);

  return (
    <group ref={groupRef}>
      {/* Invisible drag area to capture pointer events for rotation */}
      <mesh
        position={[ARC_CENTER_X, ARC_CENTER_Y, ARC_CENTER_Z]}
        onClick={handleBackgroundClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        <cylinderGeometry args={[ARC_RADIUS + 2, ARC_RADIUS + 2, 4, 32, 1, true, -Math.PI / 2, Math.PI]} />
        <meshBasicMaterial visible={false} side={THREE.DoubleSide} />
      </mesh>

      {/* Focus indicator - subtle gold ring when carousel has keyboard focus */}
      {carouselFocused && (
        <group position={[ARC_CENTER_X, ARC_CENTER_Y, ARC_CENTER_Z]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <ringGeometry args={[ARC_RADIUS - 0.1, ARC_RADIUS + 0.1, 64, 1, -Math.PI / 2, Math.PI]} />
            <meshBasicMaterial
              color="#d4af37"
              transparent
              opacity={0.4}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      )}

      {/* Connection beam from active cluster to sprawl area */}
      {activeClusterId && (() => {
        const activeSlot = slots.find((s) => s.clusterId === activeClusterId);
        const activeCluster = clusters.find((c) => c.id === activeClusterId);
        if (!activeSlot || !activeCluster?.sprawled) return null;

        // Beam goes from active cluster position to sprawl area center (right side)
        const startX = activeSlot.position.x + 1; // Slightly right of cluster
        const endX = 4; // Sprawl area center X
        const beamLength = endX - startX;

        return (
          <group position={[startX + beamLength / 2, activeSlot.position.y, activeSlot.position.z]}>
            <mesh>
              <planeGeometry args={[beamLength, 0.15]} />
              <meshBasicMaterial
                color={activeCluster.color || '#d4af37'}
                transparent
                opacity={0.3}
              />
            </mesh>
            {/* Animated pulse on beam */}
            <mesh>
              <planeGeometry args={[beamLength * 0.3, 0.08]} />
              <meshBasicMaterial
                color={activeCluster.color || '#d4af37'}
                transparent
                opacity={0.6}
              />
            </mesh>
          </group>
        );
      })()}

      {/* Screen reader announcements */}
      <Html>
        <ScreenReaderOnly
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {announcement && `Cluster carousel: ${announcement}`}
        </ScreenReaderOnly>
      </Html>

      {/* Render clusters at their calculated positions */}
      {slots.map((slot, index) => {
        const cluster = clusters.find((c) => c.id === slot.clusterId);
        if (!cluster) return null;

        // Get items for this cluster
        const clusterItems = cluster.items
          .map((id) => items[id])
          .filter(Boolean)
          .map((item) => ({
            id: item.id,
            label: item.title,
            type: item.type,
            activityLevel: item.activityLevel,
            status:
              item.status === 'active'
                ? ('active' as const)
                : item.status === 'error'
                  ? ('error' as const)
                  : item.status === 'running'
                    ? ('active' as const)
                    : ('idle' as const),
          }));

        // Calculate rotation to face toward camera
        const yRotation = Math.PI / 2; // Face right toward workspace
        const xRotation = -0.5; // Tilt up toward camera (~30 degrees)

        // Check if this cluster is being dragged during reorder
        const isBeingDragged = reorderState.draggedClusterId === slot.clusterId;

        // Check if this cluster is keyboard highlighted
        const isKeyboardHighlighted = keyboardHighlightedId === slot.clusterId;

        // Check if this cluster has tooltip visible
        const showTooltip = hoveredClusterId === slot.clusterId && tooltipVisible;

        // Calculate position adjustment during reorder
        const displayIndex = getDisplayIndex(index);
        let positionAdjustment = new THREE.Vector3(0, 0, 0);

        if (reorderState.isReordering && displayIndex !== index) {
          const anglePerClusterVal = clusters.length > 1
            ? ARC_SPAN / (clusters.length - 1)
            : 0;
          const angleDiff = (displayIndex - index) * anglePerClusterVal;
          positionAdjustment = new THREE.Vector3(
            0,
            0,
            Math.sin(slot.angle + angleDiff) * ARC_RADIUS - Math.sin(slot.angle) * ARC_RADIUS
          );
        }

        return (
          <group
            key={slot.clusterId}
            position={[
              slot.position.x + positionAdjustment.x,
              slot.position.y + positionAdjustment.y,
              slot.position.z + positionAdjustment.z,
            ]}
            scale={slot.scale}
          >
            {/* Rotation wrapper: first tilt up, then face right */}
            <group rotation={[xRotation, yRotation, 0]}>
              {/* HTML overlay for context menu triggers, pin badge, and reorder */}
              <Html
                distanceFactor={15}
                zIndexRange={[100, 0]}
                transform
                style={{ pointerEvents: 'auto' }}
              >
                <ClusterWrapper
                  $isReordering={reorderState.isReordering}
                  $isBeingDragged={isBeingDragged}
                  $isKeyboardHighlighted={isKeyboardHighlighted}
                  onContextMenu={(e) => handleClusterContextMenu(e, cluster.id)}
                  onPointerDown={(e) => handleClusterPointerDown(e, cluster.id, index)}
                  onPointerMove={handleClusterPointerMove}
                  onPointerUp={handleClusterPointerUp}
                  onPointerEnter={() => handleClusterHoverEnter(cluster.id)}
                  onPointerLeave={handleClusterHoverLeave}
                  style={{
                    transform: isBeingDragged
                      ? `translateY(${reorderState.currentY - reorderState.startY}px)`
                      : undefined,
                  }}
                >
                  {/* Pin badge */}
                  {slot.isPinned && slot.pinnedPosition && (
                    <PinBadgeContainer $position={slot.pinnedPosition}>
                      {'\u{1F4CC}'}
                    </PinBadgeContainer>
                  )}

                  {/* Reorder indicator when dragging */}
                  <AnimatePresence>
                    {reorderState.isReordering && isBeingDragged && (
                      <ReorderIndicator
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.8 }}
                      >
                        {'\u2195'}
                      </ReorderIndicator>
                    )}
                  </AnimatePresence>

                  {/* Hover tooltip */}
                  <AnimatePresence>
                    {showTooltip && (
                      <TooltipContainer
                        initial={{ opacity: 0, x: -4 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -4 }}
                        transition={{ duration: 0.15 }}
                      >
                        <TooltipTitle>{cluster.name}</TooltipTitle>
                        <TooltipSubtitle>
                          {clusterItems.length} item{clusterItems.length !== 1 ? 's' : ''}
                        </TooltipSubtitle>
                      </TooltipContainer>
                    )}
                  </AnimatePresence>
                </ClusterWrapper>
              </Html>

              <NexusCluster
                cluster={{
                  id: cluster.id,
                  name: cluster.name,
                  type: cluster.type,
                  position: [0, 0, 0], // Position handled by parent group
                  isExpanded: cluster.expanded,
                }}
                items={clusterItems}
                isSelected={selectedIds.includes(cluster.id)}
                isHovered={hoveredId === cluster.id}
                isSprawled={cluster.sprawled}
                isDimmed={!slot.isActive && activeClusterId !== null}
                disableSelfPositioning={true}
                onClick={() => handleClusterClick(cluster.id)}
                onToggleExpand={() => {}}
              />
            </group>
          </group>
        );
      })}

      {/* Context menu (rendered via Html for proper portal behavior) */}
      <Html>
        <AnimatePresence>
          {contextMenu.isOpen && (
            <>
              <ContextMenuOverlay
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={closeContextMenu}
                onContextMenu={(e) => {
                  e.preventDefault();
                  closeContextMenu();
                }}
              />
              <ContextMenuContainer
                style={{ left: contextMenu.x, top: contextMenu.y }}
                initial={{ opacity: 0, scale: 0.95, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: -4 }}
                transition={{ duration: 0.12 }}
                onMouseDown={(e) => e.stopPropagation()}
              >
                {/* Pin to top option */}
                <MenuItem
                  onClick={handlePinTop}
                  disabled={pinnedClusters.top === contextMenu.clusterId}
                >
                  <MenuItemIcon>{'\u{1F4CC}'}</MenuItemIcon>
                  {pinnedClusters.top === contextMenu.clusterId ? 'Pinned to Top' : 'Pin to Top'}
                </MenuItem>

                {/* Pin to bottom option */}
                <MenuItem
                  onClick={handlePinBottom}
                  disabled={pinnedClusters.bottom === contextMenu.clusterId}
                >
                  <MenuItemIcon>{'\u{1F4CC}'}</MenuItemIcon>
                  {pinnedClusters.bottom === contextMenu.clusterId ? 'Pinned to Bottom' : 'Pin to Bottom'}
                </MenuItem>

                {/* Unpin option (only show if pinned) */}
                {isClusterPinned(contextMenu.clusterId) && (
                  <>
                    <MenuSeparator />
                    <MenuItem onClick={handleUnpin}>
                      <MenuItemIcon>{'\u2716'}</MenuItemIcon>
                      Unpin
                    </MenuItem>
                  </>
                )}

                <MenuSeparator />

                {/* Reorder hint */}
                <MenuItem disabled style={{ fontSize: '9px', opacity: 0.6 }}>
                  <MenuItemIcon>{'\u2139'}</MenuItemIcon>
                  Hold or Cmd+drag to reorder
                </MenuItem>
              </ContextMenuContainer>
            </>
          )}
        </AnimatePresence>
      </Html>
    </group>
  );
}

export default ClusterCarousel;
