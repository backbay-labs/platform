/**
 * useSentinelDrag - Hook for sentinel drag-and-drop logic
 *
 * Tracks drag state, converts screen coordinates to 3D world positions,
 * detects monument proximity for drop targets, and manages the dispatch flow.
 */

import { useCallback, useState, useRef, useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { MonumentType, Vec3, Sentinel, Monument } from "../../types";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface SentinelDragState {
  /** Whether a sentinel is currently being dragged */
  isDragging: boolean;
  /** Index of the sentinel being dragged (0-3) */
  draggedIndex: number | null;
  /** The sentinel being dragged */
  draggedSentinel: Sentinel | null;
  /** Current mouse position in screen coordinates */
  mousePosition: { x: number; y: number };
  /** Current mouse position projected to 3D world (on a horizontal plane) */
  worldPosition: Vec3 | null;
  /** Monument type currently being hovered over, if any */
  hoveredMonument: MonumentType | null;
}

export interface UseSentinelDragOptions {
  /** Array of sentinels from context */
  sentinels: Sentinel[];
  /** Array of monuments from context */
  monuments: Monument[];
  /** Callback when monument hover state changes */
  onMonumentHover?: (type: MonumentType | null) => void;
  /** Callback when sentinel is dropped on a valid monument */
  onDrop?: (sentinelIndex: number, monumentType: MonumentType) => void;
  /** Y-level for the drop plane (default: 0.5) */
  dropPlaneY?: number;
  /** Distance threshold for monument proximity detection */
  proximityThreshold?: number;
}

export interface UseSentinelDragReturn extends SentinelDragState {
  /** Start dragging a sentinel by index */
  startDrag: (index: number, initialPosition: { x: number; y: number }) => void;
  /** Update drag position (call on mouse move) */
  updateDrag: (position: { x: number; y: number }) => void;
  /** End the drag operation */
  endDrag: () => void;
  /** Ref to attach to the drag container for event handling */
  dragContainerRef: React.RefObject<HTMLDivElement>;
}

// -----------------------------------------------------------------------------
// Hook Implementation
// -----------------------------------------------------------------------------

/**
 * Hook for managing sentinel drag-and-drop interactions
 *
 * @example
 * ```tsx
 * const { isDragging, mousePosition, hoveredMonument, startDrag, endDrag } = useSentinelDrag({
 *   sentinels: state.sentinels,
 *   monuments: state.monuments,
 *   onMonumentHover: (type) => setMonumentTargeted(type, true),
 *   onDrop: (index, monumentType) => deploySentinel(monumentType),
 * });
 * ```
 */
export function useSentinelDrag({
  sentinels,
  monuments,
  onMonumentHover,
  onDrop,
  dropPlaneY = 0.5,
  proximityThreshold = 2.5,
}: UseSentinelDragOptions): UseSentinelDragReturn {
  const dragContainerRef = useRef<HTMLDivElement>(null);
  const previousHoveredRef = useRef<MonumentType | null>(null);

  const [state, setState] = useState<SentinelDragState>({
    isDragging: false,
    draggedIndex: null,
    draggedSentinel: null,
    mousePosition: { x: 0, y: 0 },
    worldPosition: null,
    hoveredMonument: null,
  });

  // Access Three.js context for raycasting
  const { camera, size } = useThree();

  // Raycaster for screen-to-world projection
  const raycaster = useRef(new THREE.Raycaster());
  const dropPlane = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), -dropPlaneY));
  const intersectionPoint = useRef(new THREE.Vector3());

  /**
   * Project screen coordinates to world position on the drop plane
   */
  const screenToWorld = useCallback(
    (screenX: number, screenY: number): Vec3 | null => {
      if (!camera) return null;

      // Normalize screen coordinates to NDC (-1 to 1)
      const ndcX = (screenX / size.width) * 2 - 1;
      const ndcY = -(screenY / size.height) * 2 + 1;

      // Set raycaster from camera
      raycaster.current.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);

      // Intersect with the horizontal drop plane
      const ray = raycaster.current.ray;
      if (ray.intersectPlane(dropPlane.current, intersectionPoint.current)) {
        return {
          x: intersectionPoint.current.x,
          y: intersectionPoint.current.y,
          z: intersectionPoint.current.z,
        };
      }

      return null;
    },
    [camera, size]
  );

  /**
   * Find the monument closest to the given world position within threshold
   */
  const findNearestMonument = useCallback(
    (worldPos: Vec3): MonumentType | null => {
      let nearest: MonumentType | null = null;
      let nearestDist = Infinity;

      for (const monument of monuments) {
        const dx = worldPos.x - monument.position.x;
        const dz = worldPos.z - monument.position.z;
        const dist = Math.sqrt(dx * dx + dz * dz);

        if (dist < proximityThreshold && dist < nearestDist) {
          // Don't target saturated monuments
          if (monument.state !== "saturated") {
            nearestDist = dist;
            nearest = monument.type;
          }
        }
      }

      return nearest;
    },
    [monuments, proximityThreshold]
  );

  /**
   * Start dragging a sentinel
   */
  const startDrag = useCallback(
    (index: number, initialPosition: { x: number; y: number }) => {
      const sentinel = sentinels[index];
      if (!sentinel || sentinel.state === "deployed") return;

      const worldPos = screenToWorld(initialPosition.x, initialPosition.y);

      setState({
        isDragging: true,
        draggedIndex: index,
        draggedSentinel: sentinel,
        mousePosition: initialPosition,
        worldPosition: worldPos,
        hoveredMonument: null,
      });
    },
    [sentinels, screenToWorld]
  );

  /**
   * Update drag position and detect monument proximity
   */
  const updateDrag = useCallback(
    (position: { x: number; y: number }) => {
      if (!state.isDragging) return;

      const worldPos = screenToWorld(position.x, position.y);
      const hovered = worldPos ? findNearestMonument(worldPos) : null;

      // Notify on hover change
      if (hovered !== previousHoveredRef.current) {
        // Clear previous
        if (previousHoveredRef.current) {
          onMonumentHover?.(null);
        }
        // Set new
        if (hovered) {
          onMonumentHover?.(hovered);
        }
        previousHoveredRef.current = hovered;
      }

      setState((prev) => ({
        ...prev,
        mousePosition: position,
        worldPosition: worldPos,
        hoveredMonument: hovered,
      }));
    },
    [state.isDragging, screenToWorld, findNearestMonument, onMonumentHover]
  );

  /**
   * End drag operation
   */
  const endDrag = useCallback(() => {
    const { draggedIndex, hoveredMonument } = state;

    // If dropped on a valid monument, trigger the drop callback
    if (draggedIndex !== null && hoveredMonument) {
      onDrop?.(draggedIndex, hoveredMonument);
    }

    // Clear hover state
    if (previousHoveredRef.current) {
      onMonumentHover?.(null);
      previousHoveredRef.current = null;
    }

    setState({
      isDragging: false,
      draggedIndex: null,
      draggedSentinel: null,
      mousePosition: { x: 0, y: 0 },
      worldPosition: null,
      hoveredMonument: null,
    });
  }, [state, onDrop, onMonumentHover]);

  // Setup global mouse event listeners when dragging
  useEffect(() => {
    if (!state.isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      updateDrag({ x: e.clientX, y: e.clientY });
    };

    const handleMouseUp = () => {
      endDrag();
    };

    // Handle escape key to cancel drag
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // Clear hover state before resetting
        if (previousHoveredRef.current) {
          onMonumentHover?.(null);
          previousHoveredRef.current = null;
        }
        setState({
          isDragging: false,
          draggedIndex: null,
          draggedSentinel: null,
          mousePosition: { x: 0, y: 0 },
          worldPosition: null,
          hoveredMonument: null,
        });
      }
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [state.isDragging, updateDrag, endDrag, onMonumentHover]);

  return {
    ...state,
    startDrag,
    updateDrag,
    endDrag,
    dragContainerRef,
  };
}

// -----------------------------------------------------------------------------
// Standalone version (for use outside R3F context)
// -----------------------------------------------------------------------------

/**
 * Simplified drag hook that doesn't require R3F context.
 * Use this when only tracking screen positions and monument proximity
 * is handled separately.
 */
export function useSentinelDragSimple({
  sentinels,
  monuments,
  onMonumentHover,
  onDrop,
}: Omit<UseSentinelDragOptions, "dropPlaneY" | "proximityThreshold">) {
  const dragContainerRef = useRef<HTMLDivElement>(null);
  const previousHoveredRef = useRef<MonumentType | null>(null);

  const [state, setState] = useState<Omit<SentinelDragState, "worldPosition">>({
    isDragging: false,
    draggedIndex: null,
    draggedSentinel: null,
    mousePosition: { x: 0, y: 0 },
    hoveredMonument: null,
  });

  const startDrag = useCallback(
    (index: number, initialPosition: { x: number; y: number }) => {
      const sentinel = sentinels[index];
      if (!sentinel || sentinel.state === "deployed") return;

      setState({
        isDragging: true,
        draggedIndex: index,
        draggedSentinel: sentinel,
        mousePosition: initialPosition,
        hoveredMonument: null,
      });
    },
    [sentinels]
  );

  const updateDrag = useCallback(
    (position: { x: number; y: number }) => {
      if (!state.isDragging) return;

      setState((prev) => ({
        ...prev,
        mousePosition: position,
      }));
    },
    [state.isDragging]
  );

  const setHoveredMonument = useCallback(
    (type: MonumentType | null) => {
      if (type !== previousHoveredRef.current) {
        if (previousHoveredRef.current) {
          onMonumentHover?.(null);
        }
        if (type) {
          onMonumentHover?.(type);
        }
        previousHoveredRef.current = type;
      }

      setState((prev) => ({
        ...prev,
        hoveredMonument: type,
      }));
    },
    [onMonumentHover]
  );

  const endDrag = useCallback(() => {
    const { draggedIndex, hoveredMonument } = state;

    if (draggedIndex !== null && hoveredMonument) {
      onDrop?.(draggedIndex, hoveredMonument);
    }

    if (previousHoveredRef.current) {
      onMonumentHover?.(null);
      previousHoveredRef.current = null;
    }

    setState({
      isDragging: false,
      draggedIndex: null,
      draggedSentinel: null,
      mousePosition: { x: 0, y: 0 },
      hoveredMonument: null,
    });
  }, [state, onDrop, onMonumentHover]);

  useEffect(() => {
    if (!state.isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      updateDrag({ x: e.clientX, y: e.clientY });
    };

    const handleMouseUp = () => {
      endDrag();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (previousHoveredRef.current) {
          onMonumentHover?.(null);
          previousHoveredRef.current = null;
        }
        setState({
          isDragging: false,
          draggedIndex: null,
          draggedSentinel: null,
          mousePosition: { x: 0, y: 0 },
          hoveredMonument: null,
        });
      }
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [state.isDragging, updateDrag, endDrag, onMonumentHover]);

  return {
    ...state,
    worldPosition: null as Vec3 | null,
    startDrag,
    updateDrag,
    endDrag,
    setHoveredMonument,
    dragContainerRef,
  };
}

export default useSentinelDrag;
