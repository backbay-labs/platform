'use client';

/**
 * SprawledItems
 *
 * Renders items from a sprawled cluster on the hex grid.
 * Handles staggered animation of items appearing and snapping to grid positions.
 * Supports multi-layer stacking with Y-offset and opacity transitions.
 * Supports multiple layout algorithms with smooth transitions between them.
 */

import { useRef, useMemo, useEffect, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { NexusNode } from './NexusNode';
import {
  calculateLayout,
  toLayoutItems,
} from './layouts';
import {
  useNexusStore,
  type NexusItem as StoreNexusItem,
  type LayoutMode,
} from '@/state/nexusStore';

// Animation easing: cubic-bezier(0.4, 0, 0.2, 1) approximation
const easeOutCubic = (t: number): number => {
  return 1 - Math.pow(1 - t, 3);
};

// Smooth damp for layout transitions
const smoothDamp = (current: number, target: number, velocity: number, smoothTime: number, deltaTime: number): { value: number; velocity: number } => {
  const omega = 2 / smoothTime;
  const x = omega * deltaTime;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const temp = (velocity + omega * change) * deltaTime;
  const newVelocity = (velocity - omega * temp) * exp;
  const newValue = target + (change + temp) * exp;
  return { value: newValue, velocity: newVelocity };
};

// Layer stacking constants (from design spec lines 412-423)
const LAYER_STACK_DURATION = 300; // ms
const LAYER_Y_OFFSET = 4; // units per layer
const INACTIVE_LAYER_OPACITY = 0.7;
const INACTIVE_LAYER_SCALE = 0.9;

// Layout transition constants
const LAYOUT_TRANSITION_SMOOTH_TIME = 0.3; // seconds

export interface SelectionModifiers {
  shiftKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
}

interface SprawledItemsProps {
  /** Cluster ID that is sprawled */
  clusterId: string;
  /** Items to render */
  items: StoreNexusItem[];
  /** Layer index in the sprawl stack (0 = bottom) */
  layerIndex: number;
  /** Total number of layers in the stack */
  totalLayers: number;
  /** Whether this is the active (top) layer */
  isActive: boolean;
  /** Selected item IDs */
  selectedIds: string[];
  /** Hovered item ID */
  hoveredId: string | null;
  /** Focused item ID */
  focusedItemId?: string | null;
  /** Cluster center position (where items animate from) */
  clusterCenter: THREE.Vector3;
  /** Layout mode to use */
  layoutMode: LayoutMode;
  /** Callback when item is clicked (with modifier keys) */
  onItemClick?: (id: string, modifiers?: SelectionModifiers) => void;
  /** Callback when item is double-clicked */
  onItemDoubleClick?: (id: string) => void;
}

interface AnimatedItemState {
  // Current animated position
  position: THREE.Vector3;
  // Target position from layout
  targetPosition: THREE.Vector3;
  // Velocity for smooth transitions
  velocity: THREE.Vector3;
  // Visual scale and opacity
  scale: number;
  opacity: number;
  // Initial appear animation progress
  appearProgress: number;
  // Whether initial appear animation is complete
  hasAppeared: boolean;
}

export function SprawledItems({
  clusterId: _clusterId,
  items,
  layerIndex,
  totalLayers,
  isActive,
  selectedIds,
  hoveredId,
  focusedItemId,
  clusterCenter,
  layoutMode,
  onItemClick,
  onItemDoubleClick,
}: SprawledItemsProps) {
  const groupRef = useRef<THREE.Group>(null);
  const { setHovered } = useNexusStore();

  // Animation start time for initial appear
  const animStartRef = useRef<number | null>(null);
  const [initialAnimComplete, setInitialAnimComplete] = useState(false);

  // Track layout mode changes for transitions
  const prevLayoutModeRef = useRef<LayoutMode>(layoutMode);
  const isLayoutTransitioningRef = useRef(false);

  // Layer transition state
  const layerTransitionRef = useRef({
    yOffset: 0,
    targetYOffset: 0,
    scale: 1,
    targetScale: 1,
    opacity: 1,
    targetOpacity: 1,
    transitionStartTime: 0,
    isTransitioning: false,
  });

  // Track previous isActive state to trigger transitions
  const prevIsActiveRef = useRef(isActive);

  // Calculate layout positions using the unified layout system
  const layoutResult = useMemo(() => {
    const layoutItems = toLayoutItems(items);
    return calculateLayout(layoutItems, layoutMode, layerIndex, {
      spacing: 2.5,
      centerX: 0,
      centerZ: 0,
    });
  }, [items, layoutMode, layerIndex]);

  const { positions: gridPositions, staggerDelays } = layoutResult;

  // Track animated state for each item
  const itemStatesRef = useRef<Map<string, AnimatedItemState>>(new Map());

  // Initialize or update item states when items or positions change
  useEffect(() => {
    const existingStates = itemStatesRef.current;
    const newStates = new Map<string, AnimatedItemState>();

    items.forEach((item) => {
      const gridPos = gridPositions.get(item.id);
      const existing = existingStates.get(item.id);

      if (existing && existing.hasAppeared) {
        // Item already appeared, just update target position for layout transition
        newStates.set(item.id, {
          ...existing,
          targetPosition: gridPos
            ? new THREE.Vector3(gridPos.x, gridPos.y, gridPos.z)
            : existing.targetPosition,
        });
      } else {
        // New item, initialize from cluster center
        const targetPos = gridPos
          ? new THREE.Vector3(gridPos.x, gridPos.y, gridPos.z)
          : clusterCenter.clone();

        newStates.set(item.id, {
          position: clusterCenter.clone(),
          targetPosition: targetPos,
          velocity: new THREE.Vector3(0, 0, 0),
          scale: 0,
          opacity: 0,
          appearProgress: 0,
          hasAppeared: false,
        });
      }
    });

    itemStatesRef.current = newStates;

    // Reset animation if items changed (not just layout)
    if (!initialAnimComplete) {
      animStartRef.current = null;
    }
  }, [items, gridPositions, clusterCenter, initialAnimComplete]);

  // Handle layout mode changes - trigger smooth transition
  useEffect(() => {
    if (prevLayoutModeRef.current !== layoutMode && initialAnimComplete) {
      isLayoutTransitioningRef.current = true;
      prevLayoutModeRef.current = layoutMode;
    }
  }, [layoutMode, initialAnimComplete]);

  // Handle layer transition when isActive changes
  useEffect(() => {
    if (prevIsActiveRef.current !== isActive) {
      const transition = layerTransitionRef.current;

      // Calculate how many layers are above this one
      const layersAbove = totalLayers - 1 - layerIndex;

      // Target values based on active state
      transition.targetYOffset = isActive ? 0 : layersAbove * LAYER_Y_OFFSET;
      transition.targetScale = isActive ? 1 : INACTIVE_LAYER_SCALE;
      transition.targetOpacity = isActive ? 1 : INACTIVE_LAYER_OPACITY;
      transition.transitionStartTime = performance.now();
      transition.isTransitioning = true;

      prevIsActiveRef.current = isActive;
    }
  }, [isActive, layerIndex, totalLayers]);

  // Update layer offset when new layers are added above
  useEffect(() => {
    if (!isActive) {
      const transition = layerTransitionRef.current;
      const layersAbove = totalLayers - 1 - layerIndex;
      const newTargetY = layersAbove * LAYER_Y_OFFSET;

      if (transition.targetYOffset !== newTargetY) {
        transition.targetYOffset = newTargetY;
        transition.transitionStartTime = performance.now();
        transition.isTransitioning = true;
      }
    }
  }, [totalLayers, layerIndex, isActive]);

  // Animation frame
  useFrame(({ clock }, delta) => {
    if (!groupRef.current) return;

    // Initialize animation start time
    if (animStartRef.current === null) {
      animStartRef.current = clock.elapsedTime;
    }

    const elapsed = (clock.elapsedTime - animStartRef.current) * 1000; // ms
    let allInitialComplete = true;
    let anyLayoutTransitioning = false;

    items.forEach((item) => {
      const state = itemStatesRef.current.get(item.id);
      const gridPos = gridPositions.get(item.id);
      const delay = staggerDelays.get(item.id) ?? 0;

      if (!state || !gridPos) return;

      // Update target position from current layout
      state.targetPosition.set(gridPos.x, gridPos.y, gridPos.z);

      if (!state.hasAppeared) {
        // Initial appear animation (staggered)
        const itemStart = 150 + delay;
        const itemDuration = 250; // ms
        const itemElapsed = elapsed - itemStart;

        if (itemElapsed < 0) {
          // Not started yet
          state.appearProgress = 0;
          state.scale = 0;
          state.opacity = 0;
          allInitialComplete = false;
        } else if (itemElapsed < itemDuration) {
          // Animating appear
          const rawProgress = itemElapsed / itemDuration;
          const easedProgress = easeOutCubic(rawProgress);
          state.appearProgress = easedProgress;
          state.scale = easedProgress;
          state.opacity = easedProgress;
          allInitialComplete = false;

          // Lerp position from cluster center to target
          state.position.lerpVectors(clusterCenter, state.targetPosition, easedProgress);
        } else {
          // Appear complete
          state.appearProgress = 1;
          state.scale = 1;
          state.opacity = 1;
          state.hasAppeared = true;
          state.position.copy(state.targetPosition);
        }
      } else {
        // Item has appeared, handle layout transitions with smooth damp
        const distanceToTarget = state.position.distanceTo(state.targetPosition);

        if (distanceToTarget > 0.01) {
          anyLayoutTransitioning = true;

          // Smooth damp each axis
          const xResult = smoothDamp(
            state.position.x,
            state.targetPosition.x,
            state.velocity.x,
            LAYOUT_TRANSITION_SMOOTH_TIME,
            delta
          );
          const yResult = smoothDamp(
            state.position.y,
            state.targetPosition.y,
            state.velocity.y,
            LAYOUT_TRANSITION_SMOOTH_TIME,
            delta
          );
          const zResult = smoothDamp(
            state.position.z,
            state.targetPosition.z,
            state.velocity.z,
            LAYOUT_TRANSITION_SMOOTH_TIME,
            delta
          );

          state.position.set(xResult.value, yResult.value, zResult.value);
          state.velocity.set(xResult.velocity, yResult.velocity, zResult.velocity);
        } else {
          // Snap to target when close enough
          state.position.copy(state.targetPosition);
          state.velocity.set(0, 0, 0);
        }
      }
    });

    if (allInitialComplete && !initialAnimComplete) {
      setInitialAnimComplete(true);
    }

    if (!anyLayoutTransitioning && isLayoutTransitioningRef.current) {
      isLayoutTransitioningRef.current = false;
    }

    // Handle layer transition animation (for multi-layer stacking)
    const transition = layerTransitionRef.current;
    if (transition.isTransitioning) {
      const transitionElapsed = performance.now() - transition.transitionStartTime;
      const progress = Math.min(transitionElapsed / LAYER_STACK_DURATION, 1);
      const easedProgress = easeOutCubic(progress);

      // Animate Y offset, scale, and opacity
      transition.yOffset += (transition.targetYOffset - transition.yOffset) * easedProgress;
      transition.scale += (transition.targetScale - transition.scale) * easedProgress;
      transition.opacity += (transition.targetOpacity - transition.opacity) * easedProgress;

      // Apply to group
      groupRef.current.position.y = transition.yOffset;
      groupRef.current.scale.setScalar(transition.scale);

      if (progress >= 1) {
        transition.isTransitioning = false;
        transition.yOffset = transition.targetYOffset;
        transition.scale = transition.targetScale;
        transition.opacity = transition.targetOpacity;
      }
    } else {
      // Ensure correct position when not transitioning
      groupRef.current.position.y = transition.yOffset;
      groupRef.current.scale.setScalar(transition.scale);
    }
  });

  // Get current layer opacity from transition state
  const currentOpacity = layerTransitionRef.current.opacity;

  return (
    <group ref={groupRef}>
      {items.map((item) => {
        const state = itemStatesRef.current.get(item.id);

        if (!state) return null;

        // Use current animated position
        const position = state.position.clone();
        const scale = state.scale;
        const isDimmed = !isActive;

        // Combine item animation opacity with layer transition opacity
        const itemOpacity = state.opacity * currentOpacity;

        return (
          <group key={item.id} position={position} scale={[scale, scale, scale]}>
            <NexusNode
              item={{
                id: item.id,
                type: item.type,
                label: item.title,
                status:
                  item.status === 'active'
                    ? 'active'
                    : item.status === 'running'
                      ? 'running'
                      : item.status === 'error'
                        ? 'error'
                        : 'idle',
                activityLevel: item.activityLevel,
                position: new THREE.Vector3(0, 0, 0), // Position handled by parent group
              }}
              isSelected={selectedIds.includes(item.id)}
              isHovered={hoveredId === item.id}
              isFocused={focusedItemId === item.id}
              isLeaf={item.isLeaf !== false}
              isDimmed={isDimmed}
              layerOpacity={itemOpacity}
              isMultiSelected={selectedIds.length > 1 && selectedIds.includes(item.id)}
              onClick={(modifiers) => onItemClick?.(item.id, modifiers)}
              onDoubleClick={() => onItemDoubleClick?.(item.id)}
              onPointerOver={() => setHovered(item.id)}
              onPointerOut={() => setHovered(null)}
            />
          </group>
        );
      })}
    </group>
  );
}

export default SprawledItems;
