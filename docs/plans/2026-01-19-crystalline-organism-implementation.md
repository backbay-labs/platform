# Crystalline Organism Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a unified 3D visualization primitive representing any "unit of work" (Kernel, Workcell, Agent, Task) with crystalline geometry encoding type and living internal activity.

**Architecture:** React Three Fiber components with platonic solid geometry, shader-based internal activity (heartbeat, metabolism, stress), and sprawl-based containment navigation. Follows existing bb-ui patterns from SpatialWorkspace and Graph3D.

**Tech Stack:** React Three Fiber, @react-three/drei, Three.js, TypeScript, Zustand (for sprawl state)

---

## Phase 1: Types and Constants

### Task 1.1: Create Type Definitions

**Files:**
- Create: `packages/bb-ui/src/primitives/three/CrystallineOrganism/types.ts`

**Step 1: Create the types file with all interfaces**

```typescript
/**
 * CrystallineOrganism Types
 *
 * Types for the crystalline organism 3D primitive - a unified visualization
 * for units of work (kernel, workcell, agent, task) in the Backbay Nexus.
 */

import type { Vector3 } from "three";

// -----------------------------------------------------------------------------
// Organism Types
// -----------------------------------------------------------------------------

export type OrganismType =
  | "kernel"    // Octahedron - orchestrator
  | "workcell"  // Dodecahedron - sandbox
  | "agent"     // Icosahedron - worker
  | "task"      // Tetrahedron - atomic work
  | "storage"   // Cube - persistence
  | "relay"     // Torus - router
  | "swarm";    // Collection boundary

export type OrganismStatus =
  | "healthy"     // Glass/transparent facets
  | "degraded"    // Frosted facets
  | "error"       // Cracked facets
  | "offline"     // Solid/opaque facets
  | "speculative"; // Iridescent facets

// -----------------------------------------------------------------------------
// Activity System
// -----------------------------------------------------------------------------

export interface HeartbeatConfig {
  /** Beats per minute: 60 = healthy, 120 = stressed, 0 = dead */
  bpm: number;
  /** Pulse brightness 0-1 */
  intensity: number;
  /** Pulse color, typically matches organism base color */
  color: string;
}

export interface MetabolismConfig {
  /** Number of particles in flow */
  particleCount: number;
  /** Particles per second throughput */
  flowRate: number;
  /** Flow pattern: radial from center, orbital around, or chaotic */
  channels: "radial" | "orbital" | "chaotic";
  /** Particle color, typically amber for tokens */
  color: string;
}

export interface StressConfig {
  /** Stress level 0-1 */
  level: number;
  /** Type of stress visualization */
  type: "pressure" | "error" | "timeout";
}

export interface OrganismActivity {
  heartbeat: HeartbeatConfig;
  metabolism: MetabolismConfig;
  stress: StressConfig;
}

// -----------------------------------------------------------------------------
// Lattice Connections
// -----------------------------------------------------------------------------

export type LatticeEdgeType =
  | "hierarchy"      // Solid line, parent color
  | "data-flow"      // Animated particles
  | "dependency"     // Dashed line
  | "communication"  // Pulsing glow
  | "speculative";   // Dotted, iridescent

export interface LatticeEdge {
  id: string;
  source: string;
  target: string;
  type: LatticeEdgeType;
  /** 0-1, affects visual thickness */
  strength: number;
  bidirectional: boolean;
}

// -----------------------------------------------------------------------------
// Component Props
// -----------------------------------------------------------------------------

export interface CrystallineOrganismProps {
  // Identity
  id: string;
  type: OrganismType;
  label?: string;

  // Visual state
  status: OrganismStatus;
  activity: OrganismActivity;

  // Containment
  children?: CrystallineOrganismProps[];
  sprawled?: boolean;

  // Interaction
  selected?: boolean;
  hovered?: boolean;
  onSelect?: (id: string) => void;
  onSprawl?: (id: string) => void;
  onCollapse?: (id: string) => void;
  onContextMenu?: (id: string, position: Vector3) => void;
  onHover?: (id: string | null) => void;

  // Position (managed by layout algorithm)
  position?: [number, number, number];
  scale?: number;
}

export interface OrganismShellProps {
  type: OrganismType;
  status: OrganismStatus;
  color: string;
  size: number;
  selected?: boolean;
  hovered?: boolean;
}

export interface HeartbeatProps {
  config: HeartbeatConfig;
  shellRadius: number;
}

export interface MetabolismProps {
  config: MetabolismConfig;
  shellRadius: number;
}

export interface StressProps {
  config: StressConfig;
  shellRadius: number;
  baseColor: string;
}

export interface LatticeEdgeProps {
  edge: LatticeEdge;
  sourcePosition: [number, number, number];
  targetPosition: [number, number, number];
}

export interface OrganismLatticeProps {
  organisms: CrystallineOrganismProps[];
  edges: LatticeEdge[];
  layout: "hex-grid" | "force-directed" | "radial" | "manual";
  sprawlStack: string[];
  onSprawlChange?: (stack: string[]) => void;
  onSelectionChange?: (ids: string[]) => void;
}

export interface BreadcrumbProps {
  stack: string[];
  labels: Record<string, string>;
  onNavigate: (toIndex: number) => void;
}

// -----------------------------------------------------------------------------
// Layout Types
// -----------------------------------------------------------------------------

export interface HexGridPosition {
  q: number; // axial coordinate
  r: number; // axial coordinate
  x: number; // world x
  z: number; // world z
}

export interface LayoutResult {
  positions: Map<string, [number, number, number]>;
}
```

**Step 2: Verify file created**

Run: `ls -la packages/bb-ui/src/primitives/three/CrystallineOrganism/`
Expected: Directory doesn't exist yet, will be created with first file

**Step 3: Create directory and add types file**

Run: `mkdir -p packages/bb-ui/src/primitives/three/CrystallineOrganism`

---

### Task 1.2: Create Constants File

**Files:**
- Create: `packages/bb-ui/src/primitives/three/CrystallineOrganism/constants.ts`

**Step 1: Create constants with visual mappings**

```typescript
/**
 * CrystallineOrganism Constants
 *
 * Visual configuration for organism types, statuses, and animations.
 */

import type { OrganismType, OrganismStatus, OrganismActivity } from "./types";

// -----------------------------------------------------------------------------
// Color Palette
// -----------------------------------------------------------------------------

export const ORGANISM_COLORS: Record<OrganismType, string> = {
  kernel:   "#00f0ff", // cyan - orchestration
  agent:    "#ff6b9d", // pink - AI workers
  workcell: "#8b5cf6", // purple - sandboxes
  task:     "#ffaa00", // amber - work units
  storage:  "#4a6fa5", // steel - persistence
  relay:    "#00ff88", // green - communication
  swarm:    "#ffffff", // white - collection
} as const;

export const STATUS_COLORS: Record<string, string> = {
  error:   "#ff0055",
  warning: "#ffaa00",
  success: "#00ff88",
} as const;

// -----------------------------------------------------------------------------
// Geometry Configuration
// -----------------------------------------------------------------------------

export type GeometryType =
  | "octahedron"
  | "icosahedron"
  | "dodecahedron"
  | "tetrahedron"
  | "box"
  | "torus";

export const ORGANISM_GEOMETRY: Record<OrganismType, GeometryType> = {
  kernel:   "octahedron",
  agent:    "icosahedron",
  workcell: "dodecahedron",
  task:     "tetrahedron",
  storage:  "box",
  relay:    "torus",
  swarm:    "icosahedron", // swarm uses icosahedron at large scale
} as const;

export const ORGANISM_BASE_SIZE: Record<OrganismType, number> = {
  kernel:   0.6,
  agent:    0.45,
  workcell: 0.5,
  task:     0.35,
  storage:  0.4,
  relay:    0.35,
  swarm:    0.8,
} as const;

// -----------------------------------------------------------------------------
// Material Configuration by Status
// -----------------------------------------------------------------------------

export interface StatusMaterial {
  opacity: number;
  transmission: number;
  roughness: number;
  metalness: number;
  emissiveIntensity: number;
  ior: number; // index of refraction
}

export const STATUS_MATERIALS: Record<OrganismStatus, StatusMaterial> = {
  healthy: {
    opacity: 0.9,
    transmission: 0.6,
    roughness: 0.1,
    metalness: 0.3,
    emissiveIntensity: 0.2,
    ior: 1.5,
  },
  degraded: {
    opacity: 0.85,
    transmission: 0.2,
    roughness: 0.4,
    metalness: 0.2,
    emissiveIntensity: 0.15,
    ior: 1.3,
  },
  error: {
    opacity: 0.95,
    transmission: 0.1,
    roughness: 0.3,
    metalness: 0.4,
    emissiveIntensity: 0.5,
    ior: 1.2,
  },
  offline: {
    opacity: 0.6,
    transmission: 0.0,
    roughness: 0.8,
    metalness: 0.1,
    emissiveIntensity: 0.05,
    ior: 1.0,
  },
  speculative: {
    opacity: 0.7,
    transmission: 0.4,
    roughness: 0.2,
    metalness: 0.5,
    emissiveIntensity: 0.3,
    ior: 2.0, // high IOR for iridescence
  },
} as const;

// -----------------------------------------------------------------------------
// Animation Timing
// -----------------------------------------------------------------------------

export const ANIMATION_CONFIG = {
  // Sprawl transition
  sprawl: {
    shellExpandDuration: 150,
    childrenStaggerDelay: 30,
    childrenAnimateDuration: 250,
    latticeFormDelay: 250,
    latticeFormDuration: 150,
    totalDuration: 500,
    easing: "cubic-bezier(0.4, 0, 0.2, 1)",
  },

  // Interaction
  hover: {
    scaleFactor: 1.1,
    duration: 150,
  },
  select: {
    scaleFactor: 1.15,
    duration: 200,
  },

  // Internal activity
  heartbeat: {
    minBpm: 0,
    maxBpm: 180,
    pulseRadiusMultiplier: 0.8,
  },
  metabolism: {
    maxParticles: 100,
    particleSize: 0.02,
    trailLength: 5,
  },
  stress: {
    pressureColorShift: "#ffaa00",
    errorColorShift: "#ff0055",
    maxBulge: 0.1,
  },
} as const;

// -----------------------------------------------------------------------------
// Default Activity Presets
// -----------------------------------------------------------------------------

export const DEFAULT_ACTIVITY: OrganismActivity = {
  heartbeat: { bpm: 60, intensity: 0.5, color: "#00f0ff" },
  metabolism: { particleCount: 20, flowRate: 10, channels: "orbital", color: "#ffaa00" },
  stress: { level: 0, type: "pressure" },
};

export const ACTIVITY_PRESETS: Record<string, OrganismActivity> = {
  idle: {
    heartbeat: { bpm: 40, intensity: 0.3, color: "#00f0ff" },
    metabolism: { particleCount: 5, flowRate: 2, channels: "radial", color: "#ffaa00" },
    stress: { level: 0, type: "pressure" },
  },
  active: {
    heartbeat: { bpm: 72, intensity: 0.7, color: "#00f0ff" },
    metabolism: { particleCount: 40, flowRate: 25, channels: "orbital", color: "#ffaa00" },
    stress: { level: 0.1, type: "pressure" },
  },
  busy: {
    heartbeat: { bpm: 100, intensity: 0.9, color: "#ffaa00" },
    metabolism: { particleCount: 80, flowRate: 50, channels: "orbital", color: "#ffaa00" },
    stress: { level: 0.4, type: "pressure" },
  },
  error: {
    heartbeat: { bpm: 140, intensity: 1.0, color: "#ff0055" },
    metabolism: { particleCount: 10, flowRate: 5, channels: "chaotic", color: "#ff0055" },
    stress: { level: 0.8, type: "error" },
  },
  offline: {
    heartbeat: { bpm: 0, intensity: 0, color: "#4a6fa5" },
    metabolism: { particleCount: 0, flowRate: 0, channels: "radial", color: "#4a6fa5" },
    stress: { level: 0, type: "pressure" },
  },
} as const;

// -----------------------------------------------------------------------------
// Hex Grid Layout
// -----------------------------------------------------------------------------

export const HEX_GRID_CONFIG = {
  size: 1.2,        // Distance between hex centers
  height: 0,        // Y position for grid plane
  maxRadius: 5,     // Maximum grid radius in hex units
} as const;

// -----------------------------------------------------------------------------
// Lattice Edge Styles
// -----------------------------------------------------------------------------

export const EDGE_STYLES = {
  hierarchy: {
    lineWidth: 2,
    dashArray: null,
    particleFlow: false,
    pulseGlow: false,
  },
  "data-flow": {
    lineWidth: 1.5,
    dashArray: null,
    particleFlow: true,
    pulseGlow: false,
  },
  dependency: {
    lineWidth: 1,
    dashArray: [0.1, 0.05],
    particleFlow: false,
    pulseGlow: false,
  },
  communication: {
    lineWidth: 1.5,
    dashArray: null,
    particleFlow: false,
    pulseGlow: true,
  },
  speculative: {
    lineWidth: 1,
    dashArray: [0.03, 0.03],
    particleFlow: false,
    pulseGlow: true,
  },
} as const;
```

**Step 2: Commit types and constants**

```bash
git add packages/bb-ui/src/primitives/three/CrystallineOrganism/
git commit -m "feat(bb-ui): add CrystallineOrganism types and constants

- Define OrganismType, OrganismStatus, and activity interfaces
- Add geometry mappings for platonic solids
- Configure status-based material properties
- Set animation timing and activity presets"
```

---

## Phase 2: Organism Shell Renderer

### Task 2.1: Create OrganismShell Component

**Files:**
- Create: `packages/bb-ui/src/primitives/three/CrystallineOrganism/OrganismShell.tsx`

**Step 1: Create the shell component with all geometries**

```typescript
/**
 * OrganismShell
 *
 * Renders the crystalline shell (platonic solid) with status-based materials.
 */

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type { OrganismShellProps } from "./types";
import {
  ORGANISM_GEOMETRY,
  STATUS_MATERIALS,
  ANIMATION_CONFIG,
} from "./constants";

// Geometry factory - creates the appropriate platonic solid
function createGeometry(type: string, size: number): THREE.BufferGeometry {
  switch (type) {
    case "octahedron":
      return new THREE.OctahedronGeometry(size);
    case "icosahedron":
      return new THREE.IcosahedronGeometry(size, 0);
    case "dodecahedron":
      return new THREE.DodecahedronGeometry(size);
    case "tetrahedron":
      return new THREE.TetrahedronGeometry(size);
    case "box":
      return new THREE.BoxGeometry(size * 1.4, size * 1.4, size * 1.4);
    case "torus":
      return new THREE.TorusGeometry(size, size * 0.35, 16, 32);
    default:
      return new THREE.IcosahedronGeometry(size, 0);
  }
}

export function OrganismShell({
  type,
  status,
  color,
  size,
  selected = false,
  hovered = false,
}: OrganismShellProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const targetScaleRef = useRef(new THREE.Vector3(1, 1, 1));

  const geometryType = ORGANISM_GEOMETRY[type];
  const material = STATUS_MATERIALS[status];

  const geometry = useMemo(
    () => createGeometry(geometryType, size),
    [geometryType, size]
  );

  // Emissive color - shifts based on status
  const emissiveColor = useMemo(() => {
    if (status === "error") return "#ff0055";
    if (status === "speculative") return color; // Will shimmer via shader
    return color;
  }, [status, color]);

  useFrame(({ clock }, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const t = clock.elapsedTime;
    const scaleAlpha = 1 - Math.exp(-delta * 12);

    // Calculate target scale
    let targetScale = 1;
    if (selected) {
      targetScale = ANIMATION_CONFIG.select.scaleFactor;
    } else if (hovered) {
      targetScale = ANIMATION_CONFIG.hover.scaleFactor;
    }

    // Add subtle breathing animation for healthy status
    if (status === "healthy" && !selected && !hovered) {
      targetScale += 0.02 * Math.sin(t * 0.5);
    }

    // Error status gets a rapid flicker
    if (status === "error") {
      targetScale += 0.03 * Math.sin(t * 8);
    }

    // Speculative status gets shimmering scale
    if (status === "speculative") {
      targetScale += 0.02 * Math.sin(t * 2) * Math.cos(t * 3);
    }

    targetScaleRef.current.setScalar(targetScale);
    mesh.scale.lerp(targetScaleRef.current, scaleAlpha);

    // Slow rotation for visual interest
    mesh.rotation.y += delta * 0.1;
    mesh.rotation.x += delta * 0.05;
  });

  return (
    <group>
      {/* Main crystalline shell */}
      <mesh ref={meshRef} geometry={geometry}>
        <meshPhysicalMaterial
          color={color}
          emissive={emissiveColor}
          emissiveIntensity={material.emissiveIntensity}
          roughness={material.roughness}
          metalness={material.metalness}
          transparent
          opacity={material.opacity}
          transmission={material.transmission}
          ior={material.ior}
          thickness={size * 0.5}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Selection ring */}
      {selected && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[size * 1.4, size * 1.5, 32]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={0.6}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}

      {/* Hover glow */}
      {(hovered || selected) && (
        <mesh>
          <sphereGeometry args={[size * 1.6, 32, 32]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={selected ? 0.15 : 0.1}
            side={THREE.BackSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Error crack overlay - rendered as wireframe with displacement */}
      {status === "error" && (
        <mesh geometry={geometry}>
          <meshBasicMaterial
            color="#ff0055"
            wireframe
            transparent
            opacity={0.4}
          />
        </mesh>
      )}
    </group>
  );
}
```

**Step 2: Verify component compiles**

Run: `cd packages/bb-ui && bun run build 2>&1 | head -50`
Expected: No TypeScript errors related to OrganismShell

**Step 3: Commit shell component**

```bash
git add packages/bb-ui/src/primitives/three/CrystallineOrganism/OrganismShell.tsx
git commit -m "feat(bb-ui): add OrganismShell platonic solid renderer

- Support all 6 geometries (octahedron, icosahedron, dodecahedron, tetrahedron, box, torus)
- Status-based material properties (glass, frosted, cracked, solid, iridescent)
- Selection ring and hover glow effects
- Error crack overlay wireframe"
```

---

### Task 2.2: Create Main CrystallineOrganism Component

**Files:**
- Create: `packages/bb-ui/src/primitives/three/CrystallineOrganism/CrystallineOrganism.tsx`

**Step 1: Create the main organism component**

```typescript
/**
 * CrystallineOrganism
 *
 * Main component that composes shell + internal activity systems.
 */

import { useRef, useCallback, useState } from "react";
import { Html } from "@react-three/drei";
import { ThreeEvent, useFrame } from "@react-three/fiber";
import { motion } from "framer-motion";
import * as THREE from "three";

import type { CrystallineOrganismProps } from "./types";
import { ORGANISM_COLORS, ORGANISM_BASE_SIZE } from "./constants";
import { OrganismShell } from "./OrganismShell";

export function CrystallineOrganism({
  id,
  type,
  label,
  status,
  activity,
  children,
  sprawled = false,
  selected = false,
  hovered = false,
  onSelect,
  onSprawl,
  onCollapse,
  onContextMenu,
  onHover,
  position = [0, 0, 0],
  scale = 1,
}: CrystallineOrganismProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [isLocalHovered, setIsLocalHovered] = useState(false);

  const color = ORGANISM_COLORS[type];
  const baseSize = ORGANISM_BASE_SIZE[type] * scale;

  const effectiveHovered = hovered || isLocalHovered;

  // Handle click - select or sprawl depending on whether it has children
  const handleClick = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      if (children && children.length > 0 && !sprawled) {
        onSprawl?.(id);
      } else {
        onSelect?.(id);
      }
    },
    [id, children, sprawled, onSprawl, onSelect]
  );

  const handleDoubleClick = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      if (sprawled) {
        onCollapse?.(id);
      } else if (children && children.length > 0) {
        onSprawl?.(id);
      }
    },
    [id, sprawled, children, onSprawl, onCollapse]
  );

  const handleContextMenu = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      const pos = groupRef.current?.position ?? new THREE.Vector3();
      onContextMenu?.(id, pos);
    },
    [id, onContextMenu]
  );

  const handlePointerOver = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      setIsLocalHovered(true);
      onHover?.(id);
      document.body.style.cursor = "pointer";
    },
    [id, onHover]
  );

  const handlePointerOut = useCallback(() => {
    setIsLocalHovered(false);
    onHover?.(null);
    document.body.style.cursor = "auto";
  }, [onHover]);

  // Animate position
  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;

    const targetPos = new THREE.Vector3(...position);
    group.position.lerp(targetPos, 1 - Math.exp(-delta * 8));
  });

  return (
    <group ref={groupRef} position={position}>
      {/* Interaction mesh - invisible but clickable */}
      <mesh
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onContextMenu={handleContextMenu}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        <sphereGeometry args={[baseSize * 1.5, 16, 16]} />
        <meshBasicMaterial visible={false} />
      </mesh>

      {/* Crystalline shell */}
      <OrganismShell
        type={type}
        status={status}
        color={color}
        size={baseSize}
        selected={selected}
        hovered={effectiveHovered}
      />

      {/* Internal activity will be added in Phase 2 */}
      {/* <Heartbeat config={activity.heartbeat} shellRadius={baseSize} /> */}
      {/* <Metabolism config={activity.metabolism} shellRadius={baseSize} /> */}
      {/* <Stress config={activity.stress} shellRadius={baseSize} baseColor={color} /> */}

      {/* Label */}
      {(label && (effectiveHovered || selected)) && (
        <Html
          distanceFactor={12}
          zIndexRange={[100, 0]}
          style={{ pointerEvents: "none" }}
        >
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: -baseSize * 40 - 12 }}
            transition={{ duration: 0.15 }}
            className="flex flex-col items-center"
          >
            <div
              className="px-2 py-1 rounded-full border backdrop-blur-md bg-black/80 border-white/25 shadow-lg"
            >
              <div className="text-[10px] font-mono font-semibold whitespace-nowrap text-white">
                {label}
              </div>
            </div>

            {/* Type chip */}
            <div
              className="text-[7px] uppercase tracking-[0.18em] font-bold mt-1 px-1.5 py-px rounded border bg-black/40 backdrop-blur-sm"
              style={{
                color: color,
                borderColor: `${color}33`,
                boxShadow: `0 0 6px ${color}22`,
              }}
            >
              {type}
            </div>

            {/* Status indicator */}
            {status !== "healthy" && (
              <div
                className="text-[6px] uppercase tracking-wider mt-0.5 px-1 py-px rounded"
                style={{
                  color: status === "error" ? "#ff0055" :
                         status === "degraded" ? "#ffaa00" :
                         status === "offline" ? "#666" : "#00f0ff",
                  backgroundColor: "rgba(0,0,0,0.6)",
                }}
              >
                {status}
              </div>
            )}
          </motion.div>
        </Html>
      )}

      {/* Children indicator when not sprawled */}
      {children && children.length > 0 && !sprawled && (
        <Html
          distanceFactor={16}
          zIndexRange={[50, 0]}
          style={{ pointerEvents: "none" }}
          position={[0, -baseSize * 1.2, 0]}
        >
          <div className="text-[8px] font-mono text-white/50 bg-black/40 px-1 rounded">
            +{children.length}
          </div>
        </Html>
      )}
    </group>
  );
}
```

**Step 2: Verify component compiles**

Run: `cd packages/bb-ui && bun run build 2>&1 | head -50`
Expected: No TypeScript errors related to CrystallineOrganism

**Step 3: Commit main component**

```bash
git add packages/bb-ui/src/primitives/three/CrystallineOrganism/CrystallineOrganism.tsx
git commit -m "feat(bb-ui): add CrystallineOrganism main component

- Compose shell with interaction handling
- Click to select or sprawl (if has children)
- Double-click to collapse sprawled
- Hover/selection labels with type and status chips
- Children count indicator"
```

---

### Task 2.3: Create Index and Export

**Files:**
- Create: `packages/bb-ui/src/primitives/three/CrystallineOrganism/index.ts`
- Modify: `packages/bb-ui/src/primitives/three/index.ts`

**Step 1: Create index file**

```typescript
/**
 * CrystallineOrganism
 *
 * Unified 3D visualization primitive for units of work.
 */

export * from "./types";
export * from "./constants";
export { CrystallineOrganism } from "./CrystallineOrganism";
export { OrganismShell } from "./OrganismShell";
```

**Step 2: Add export to three/index.ts**

Add this line to `packages/bb-ui/src/primitives/three/index.ts`:

```typescript
// CrystallineOrganism - unified unit-of-work visualization
export * from "./CrystallineOrganism";
```

**Step 3: Commit exports**

```bash
git add packages/bb-ui/src/primitives/three/CrystallineOrganism/index.ts
git add packages/bb-ui/src/primitives/three/index.ts
git commit -m "feat(bb-ui): export CrystallineOrganism from three primitives"
```

---

### Task 2.4: Create Storybook Stories

**Files:**
- Create: `packages/bb-ui/src/primitives/three/CrystallineOrganism/CrystallineOrganism.stories.tsx`

**Step 1: Create stories file**

```typescript
/**
 * CrystallineOrganism Stories
 */

import type { Meta, StoryObj } from "@storybook/react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useState } from "react";

import { CrystallineOrganism } from "./CrystallineOrganism";
import { OrganismShell } from "./OrganismShell";
import {
  ORGANISM_COLORS,
  ORGANISM_BASE_SIZE,
  ACTIVITY_PRESETS,
  DEFAULT_ACTIVITY,
} from "./constants";
import type { OrganismType, OrganismStatus, CrystallineOrganismProps } from "./types";

// -----------------------------------------------------------------------------
// Story Setup
// -----------------------------------------------------------------------------

const CanvasWrapper = ({ children }: { children: React.ReactNode }) => (
  <div style={{ width: "100%", height: "500px", background: "linear-gradient(to bottom, #050812, #0a0f1a)" }}>
    <Canvas camera={{ position: [0, 2, 5], fov: 50 }} dpr={[1, 2]}>
      <ambientLight intensity={0.4} />
      <directionalLight position={[5, 5, 5]} intensity={0.8} />
      <directionalLight position={[-5, 3, -5]} intensity={0.4} />
      <OrbitControls enablePan={false} />
      {children}
    </Canvas>
  </div>
);

// -----------------------------------------------------------------------------
// Shell Stories
// -----------------------------------------------------------------------------

const ShellMeta: Meta<typeof OrganismShell> = {
  title: "Three/CrystallineOrganism/Shell",
  component: OrganismShell,
  decorators: [(Story) => <CanvasWrapper><Story /></CanvasWrapper>],
};

export default ShellMeta;

type ShellStory = StoryObj<typeof OrganismShell>;

export const AllGeometries: ShellStory = {
  render: () => {
    const types: OrganismType[] = ["kernel", "agent", "workcell", "task", "storage", "relay"];
    return (
      <>
        {types.map((type, i) => (
          <group key={type} position={[(i - 2.5) * 1.5, 0, 0]}>
            <OrganismShell
              type={type}
              status="healthy"
              color={ORGANISM_COLORS[type]}
              size={ORGANISM_BASE_SIZE[type]}
            />
          </group>
        ))}
      </>
    );
  },
};

export const AllStatuses: ShellStory = {
  render: () => {
    const statuses: OrganismStatus[] = ["healthy", "degraded", "error", "offline", "speculative"];
    return (
      <>
        {statuses.map((status, i) => (
          <group key={status} position={[(i - 2) * 1.8, 0, 0]}>
            <OrganismShell
              type="kernel"
              status={status}
              color={ORGANISM_COLORS.kernel}
              size={0.5}
            />
          </group>
        ))}
      </>
    );
  },
};

export const SelectionStates: ShellStory = {
  render: () => (
    <>
      <group position={[-2, 0, 0]}>
        <OrganismShell type="agent" status="healthy" color={ORGANISM_COLORS.agent} size={0.45} />
      </group>
      <group position={[0, 0, 0]}>
        <OrganismShell type="agent" status="healthy" color={ORGANISM_COLORS.agent} size={0.45} hovered />
      </group>
      <group position={[2, 0, 0]}>
        <OrganismShell type="agent" status="healthy" color={ORGANISM_COLORS.agent} size={0.45} selected />
      </group>
    </>
  ),
};

// -----------------------------------------------------------------------------
// Full Organism Stories
// -----------------------------------------------------------------------------

export const SingleOrganism: StoryObj<typeof CrystallineOrganism> = {
  render: () => {
    const [selected, setSelected] = useState<string | null>(null);

    return (
      <CrystallineOrganism
        id="kernel-01"
        type="kernel"
        label="Kernel-01"
        status="healthy"
        activity={ACTIVITY_PRESETS.active}
        selected={selected === "kernel-01"}
        onSelect={setSelected}
      />
    );
  },
};

export const OrganismGrid: StoryObj<typeof CrystallineOrganism> = {
  render: () => {
    const [selected, setSelected] = useState<string | null>(null);

    const organisms: CrystallineOrganismProps[] = [
      { id: "kernel", type: "kernel", label: "Kernel", status: "healthy", activity: ACTIVITY_PRESETS.active, position: [-2, 0, -2] },
      { id: "wc-01", type: "workcell", label: "WC-01", status: "healthy", activity: ACTIVITY_PRESETS.active, position: [0, 0, -2] },
      { id: "wc-02", type: "workcell", label: "WC-02", status: "degraded", activity: ACTIVITY_PRESETS.busy, position: [2, 0, -2] },
      { id: "agent-01", type: "agent", label: "Agent-01", status: "healthy", activity: ACTIVITY_PRESETS.active, position: [-2, 0, 0] },
      { id: "agent-02", type: "agent", label: "Agent-02", status: "error", activity: ACTIVITY_PRESETS.error, position: [0, 0, 0] },
      { id: "task-01", type: "task", label: "Task-01", status: "healthy", activity: ACTIVITY_PRESETS.idle, position: [2, 0, 0] },
      { id: "storage", type: "storage", label: "Storage", status: "offline", activity: ACTIVITY_PRESETS.offline, position: [-1, 0, 2] },
      { id: "relay", type: "relay", label: "Relay", status: "speculative", activity: ACTIVITY_PRESETS.idle, position: [1, 0, 2] },
    ];

    return (
      <>
        {organisms.map((org) => (
          <CrystallineOrganism
            key={org.id}
            {...org}
            selected={selected === org.id}
            onSelect={setSelected}
          />
        ))}
      </>
    );
  },
};

export const WithChildren: StoryObj<typeof CrystallineOrganism> = {
  render: () => {
    const childOrganisms: CrystallineOrganismProps[] = [
      { id: "task-1", type: "task", label: "Task-1", status: "healthy", activity: DEFAULT_ACTIVITY },
      { id: "task-2", type: "task", label: "Task-2", status: "healthy", activity: DEFAULT_ACTIVITY },
      { id: "task-3", type: "task", label: "Task-3", status: "error", activity: ACTIVITY_PRESETS.error },
    ];

    return (
      <CrystallineOrganism
        id="workcell-01"
        type="workcell"
        label="Workcell-01"
        status="healthy"
        activity={ACTIVITY_PRESETS.active}
        children={childOrganisms}
        onSprawl={(id) => console.log("Sprawl:", id)}
      />
    );
  },
};
```

**Step 2: Run Storybook to verify**

Run: `cd packages/bb-ui && bun run storybook`
Expected: Stories render without errors, all geometries visible

**Step 3: Commit stories**

```bash
git add packages/bb-ui/src/primitives/three/CrystallineOrganism/CrystallineOrganism.stories.tsx
git commit -m "feat(bb-ui): add CrystallineOrganism Storybook stories

- AllGeometries: display all 6 platonic solids
- AllStatuses: show healthy/degraded/error/offline/speculative materials
- SelectionStates: demonstrate hover and selection
- OrganismGrid: 8-organism layout with various states
- WithChildren: organism with child count indicator"
```

---

## Phase 3: Internal Activity System

### Task 3.1: Create Heartbeat Component

**Files:**
- Create: `packages/bb-ui/src/primitives/three/CrystallineOrganism/Heartbeat.tsx`

**Step 1: Create heartbeat pulse animation**

```typescript
/**
 * Heartbeat
 *
 * Central pulse animation emanating from nucleus outward.
 */

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type { HeartbeatProps } from "./types";
import { ANIMATION_CONFIG } from "./constants";

export function Heartbeat({ config, shellRadius }: HeartbeatProps) {
  const { bpm, intensity, color } = config;
  const { pulseRadiusMultiplier } = ANIMATION_CONFIG.heartbeat;

  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.MeshBasicMaterial>(null);

  // Convert BPM to seconds per beat
  const beatInterval = bpm > 0 ? 60 / bpm : 0;

  // Pulse rings - we'll animate scale and opacity
  const maxRadius = shellRadius * pulseRadiusMultiplier;

  useFrame(({ clock }) => {
    if (!meshRef.current || !materialRef.current || bpm === 0) return;

    const t = clock.elapsedTime;

    // Calculate pulse phase (0-1 within beat interval)
    const phase = beatInterval > 0 ? (t % beatInterval) / beatInterval : 0;

    // Scale expands from center
    const scale = phase * maxRadius;
    meshRef.current.scale.setScalar(Math.max(0.01, scale));

    // Opacity fades as it expands
    const opacity = (1 - phase) * intensity * 0.6;
    materialRef.current.opacity = opacity;
  });

  if (bpm === 0) return null;

  return (
    <mesh ref={meshRef}>
      <sphereGeometry args={[1, 16, 16]} />
      <meshBasicMaterial
        ref={materialRef}
        color={color}
        transparent
        opacity={0}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        side={THREE.BackSide}
      />
    </mesh>
  );
}
```

**Step 2: Commit heartbeat**

```bash
git add packages/bb-ui/src/primitives/three/CrystallineOrganism/Heartbeat.tsx
git commit -m "feat(bb-ui): add Heartbeat pulse animation component

- Expanding sphere pulse from center
- BPM-configurable beat rate
- Opacity fades as pulse expands
- Additive blending for glow effect"
```

---

### Task 3.2: Create Metabolism Particle System

**Files:**
- Create: `packages/bb-ui/src/primitives/three/CrystallineOrganism/Metabolism.tsx`

**Step 1: Create particle flow system**

```typescript
/**
 * Metabolism
 *
 * Particle streams flowing through internal channels.
 */

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type { MetabolismProps } from "./types";
import { ANIMATION_CONFIG } from "./constants";

interface Particle {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  phase: number;
  speed: number;
}

export function Metabolism({ config, shellRadius }: MetabolismProps) {
  const { particleCount, flowRate, channels, color } = config;
  const { particleSize } = ANIMATION_CONFIG.metabolism;

  const pointsRef = useRef<THREE.Points>(null);
  const particlesRef = useRef<Particle[]>([]);

  // Initialize particles
  const [positions, particleData] = useMemo(() => {
    const count = Math.min(particleCount, ANIMATION_CONFIG.metabolism.maxParticles);
    const pos = new Float32Array(count * 3);
    const particles: Particle[] = [];

    for (let i = 0; i < count; i++) {
      const phase = Math.random() * Math.PI * 2;
      const speed = 0.5 + Math.random() * 0.5;

      // Initial position near center
      const r = Math.random() * shellRadius * 0.3;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;

      const x = r * Math.sin(phi) * Math.cos(theta);
      const y = r * Math.sin(phi) * Math.sin(theta);
      const z = r * Math.cos(phi);

      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;

      particles.push({
        position: new THREE.Vector3(x, y, z),
        velocity: new THREE.Vector3(),
        phase,
        speed,
      });
    }

    return [pos, particles];
  }, [particleCount, shellRadius]);

  particlesRef.current = particleData;

  useFrame(({ clock }, delta) => {
    if (!pointsRef.current || particleCount === 0) return;

    const t = clock.elapsedTime;
    const geometry = pointsRef.current.geometry;
    const positionAttr = geometry.getAttribute("position");
    const positions = positionAttr.array as Float32Array;

    const flowSpeed = (flowRate / 30) * delta * 2;
    const maxR = shellRadius * 0.85;

    particlesRef.current.forEach((particle, i) => {
      const { position, phase, speed } = particle;

      switch (channels) {
        case "radial": {
          // Particles move outward from center, respawn at center
          const dir = position.clone().normalize();
          position.add(dir.multiplyScalar(flowSpeed * speed));

          if (position.length() > maxR) {
            position.set(0, 0, 0);
          }
          break;
        }

        case "orbital": {
          // Particles orbit around Y axis
          const angle = t * speed + phase;
          const orbitR = shellRadius * (0.3 + 0.4 * ((i % 3) / 3));
          const height = Math.sin(angle * 0.5 + phase) * shellRadius * 0.3;

          position.x = Math.cos(angle) * orbitR;
          position.y = height;
          position.z = Math.sin(angle) * orbitR;
          break;
        }

        case "chaotic": {
          // Random walk with occasional jumps
          const noise = new THREE.Vector3(
            (Math.random() - 0.5) * flowSpeed * 3,
            (Math.random() - 0.5) * flowSpeed * 3,
            (Math.random() - 0.5) * flowSpeed * 3
          );
          position.add(noise);

          // Contain within shell
          if (position.length() > maxR) {
            position.multiplyScalar(maxR / position.length());
          }
          break;
        }
      }

      positions[i * 3] = position.x;
      positions[i * 3 + 1] = position.y;
      positions[i * 3 + 2] = position.z;
    });

    positionAttr.needsUpdate = true;
  });

  if (particleCount === 0) return null;

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={positions.length / 3}
          array={positions}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        color={color}
        size={particleSize}
        transparent
        opacity={0.8}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        sizeAttenuation
      />
    </points>
  );
}
```

**Step 2: Commit metabolism**

```bash
git add packages/bb-ui/src/primitives/three/CrystallineOrganism/Metabolism.tsx
git commit -m "feat(bb-ui): add Metabolism particle flow system

- Radial: particles flow outward from center
- Orbital: particles orbit around Y axis
- Chaotic: random walk with containment
- Configurable particle count and flow rate"
```

---

### Task 3.3: Create Stress Visualization

**Files:**
- Create: `packages/bb-ui/src/primitives/three/CrystallineOrganism/Stress.tsx`

**Step 1: Create stress membrane distortion**

```typescript
/**
 * Stress
 *
 * Membrane distortion and color shift for stress visualization.
 */

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type { StressProps } from "./types";
import { ANIMATION_CONFIG, STATUS_COLORS } from "./constants";

export function Stress({ config, shellRadius, baseColor }: StressProps) {
  const { level, type } = config;
  const { pressureColorShift, errorColorShift, maxBulge } = ANIMATION_CONFIG.stress;

  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.MeshBasicMaterial>(null);

  const stressColor = useMemo(() => {
    if (level === 0) return baseColor;

    const base = new THREE.Color(baseColor);
    const target = new THREE.Color(
      type === "error" ? errorColorShift : pressureColorShift
    );

    return base.lerp(target, level * 0.7).getHexString();
  }, [baseColor, level, type]);

  useFrame(({ clock }) => {
    if (!meshRef.current || !materialRef.current || level === 0) return;

    const t = clock.elapsedTime;

    // Bulge effect based on stress level
    const bulgeAmount = level * maxBulge;
    const pulseFreq = type === "error" ? 8 : type === "timeout" ? 0.5 : 2;
    const pulse = 1 + bulgeAmount * Math.sin(t * pulseFreq);

    meshRef.current.scale.setScalar(shellRadius * 1.1 * pulse);

    // Opacity increases with stress
    materialRef.current.opacity = level * 0.3;
  });

  if (level === 0) return null;

  return (
    <mesh ref={meshRef}>
      <sphereGeometry args={[1, 32, 32]} />
      <meshBasicMaterial
        ref={materialRef}
        color={`#${stressColor}`}
        transparent
        opacity={0}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        side={THREE.FrontSide}
      />
    </mesh>
  );
}
```

**Step 2: Commit stress**

```bash
git add packages/bb-ui/src/primitives/three/CrystallineOrganism/Stress.tsx
git commit -m "feat(bb-ui): add Stress membrane distortion component

- Pressure: orange color shift, medium pulse
- Error: red color shift, rapid pulse
- Timeout: slow pulse, frozen feeling
- Bulge effect scales with stress level"
```

---

### Task 3.4: Integrate Activity into Main Component

**Files:**
- Modify: `packages/bb-ui/src/primitives/three/CrystallineOrganism/CrystallineOrganism.tsx`
- Modify: `packages/bb-ui/src/primitives/three/CrystallineOrganism/index.ts`

**Step 1: Uncomment activity imports and add components in CrystallineOrganism.tsx**

Replace the commented activity section with:

```typescript
// Add imports at top
import { Heartbeat } from "./Heartbeat";
import { Metabolism } from "./Metabolism";
import { Stress } from "./Stress";

// Replace the commented section with:
      {/* Internal activity systems */}
      <Heartbeat config={activity.heartbeat} shellRadius={baseSize} />
      <Metabolism config={activity.metabolism} shellRadius={baseSize} />
      <Stress config={activity.stress} shellRadius={baseSize} baseColor={color} />
```

**Step 2: Update index.ts exports**

```typescript
export { Heartbeat } from "./Heartbeat";
export { Metabolism } from "./Metabolism";
export { Stress } from "./Stress";
```

**Step 3: Commit integration**

```bash
git add packages/bb-ui/src/primitives/three/CrystallineOrganism/
git commit -m "feat(bb-ui): integrate activity systems into CrystallineOrganism

- Heartbeat pulse visible through shell
- Metabolism particles flow inside
- Stress distortion on membrane
- All three systems compose correctly"
```

---

## Phase 4: Lattice Layout and Sprawl

### Task 4.1: Create Hex Grid Layout Algorithm

**Files:**
- Create: `packages/bb-ui/src/primitives/three/CrystallineOrganism/layouts/hexGrid.ts`

**Step 1: Create hex grid positioning**

```typescript
/**
 * Hex Grid Layout
 *
 * Positions organisms on hex grid intersections radiating from center.
 */

import type { HexGridPosition, LayoutResult } from "../types";
import { HEX_GRID_CONFIG } from "../constants";

/**
 * Convert axial coordinates (q, r) to world position (x, z)
 */
export function axialToWorld(q: number, r: number): [number, number] {
  const { size } = HEX_GRID_CONFIG;
  const x = size * (Math.sqrt(3) * q + (Math.sqrt(3) / 2) * r);
  const z = size * (3 / 2) * r;
  return [x, z];
}

/**
 * Get hex positions in a spiral pattern from center
 */
export function getHexSpiral(count: number): HexGridPosition[] {
  const positions: HexGridPosition[] = [];

  // Center position
  positions.push({ q: 0, r: 0, x: 0, z: 0 });

  if (count <= 1) return positions;

  // Spiral outward
  let q = 0;
  let r = 0;
  let ring = 1;

  // Direction vectors for hex movement
  const directions = [
    [1, 0],   // E
    [0, 1],   // SE
    [-1, 1],  // SW
    [-1, 0],  // W
    [0, -1],  // NW
    [1, -1],  // NE
  ];

  while (positions.length < count) {
    // Start each ring at (ring, 0)
    q = ring;
    r = 0;

    for (let dir = 0; dir < 6; dir++) {
      for (let step = 0; step < ring; step++) {
        if (positions.length >= count) break;

        const [wx, wz] = axialToWorld(q, r);
        positions.push({ q, r, x: wx, z: wz });

        q += directions[dir][0];
        r += directions[dir][1];
      }
    }

    ring++;
    if (ring > HEX_GRID_CONFIG.maxRadius) break;
  }

  return positions.slice(0, count);
}

/**
 * Layout organisms on hex grid
 */
export function hexGridLayout(organismIds: string[]): LayoutResult {
  const hexPositions = getHexSpiral(organismIds.length);
  const positions = new Map<string, [number, number, number]>();

  organismIds.forEach((id, i) => {
    const hex = hexPositions[i];
    if (hex) {
      positions.set(id, [hex.x, HEX_GRID_CONFIG.height, hex.z]);
    }
  });

  return { positions };
}
```

**Step 2: Create layouts index**

Create `packages/bb-ui/src/primitives/three/CrystallineOrganism/layouts/index.ts`:

```typescript
export * from "./hexGrid";
```

**Step 3: Commit layout**

```bash
git add packages/bb-ui/src/primitives/three/CrystallineOrganism/layouts/
git commit -m "feat(bb-ui): add hex grid layout algorithm

- Axial to world coordinate conversion
- Spiral pattern from center
- Configurable grid size and max radius"
```

---

### Task 4.2: Create OrganismLattice Container

**Files:**
- Create: `packages/bb-ui/src/primitives/three/CrystallineOrganism/OrganismLattice.tsx`

**Step 1: Create lattice container with sprawl**

```typescript
/**
 * OrganismLattice
 *
 * Container that manages layout, sprawl, and connections between organisms.
 */

import { useState, useCallback, useMemo } from "react";
import * as THREE from "three";

import type { OrganismLatticeProps, CrystallineOrganismProps } from "./types";
import { CrystallineOrganism } from "./CrystallineOrganism";
import { LatticeEdge } from "./LatticeEdge";
import { hexGridLayout } from "./layouts/hexGrid";

export function OrganismLattice({
  organisms,
  edges,
  layout = "hex-grid",
  sprawlStack = [],
  onSprawlChange,
  onSelectionChange,
}: OrganismLatticeProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  // Get currently visible organisms based on sprawl stack
  const visibleOrganisms = useMemo(() => {
    if (sprawlStack.length === 0) {
      // Show top-level organisms (those without a parent in the list)
      return organisms.filter(
        (org) => !organisms.some((parent) => parent.children?.some((c) => c.id === org.id))
      );
    }

    // Find the sprawled organism and return its children
    const sprawledId = sprawlStack[sprawlStack.length - 1];
    const sprawled = organisms.find((o) => o.id === sprawledId);
    return sprawled?.children ?? [];
  }, [organisms, sprawlStack]);

  // Calculate positions based on layout
  const positions = useMemo(() => {
    const ids = visibleOrganisms.map((o) => o.id);

    switch (layout) {
      case "hex-grid":
        return hexGridLayout(ids);
      case "manual":
        // Use positions from props
        const manual = new Map<string, [number, number, number]>();
        visibleOrganisms.forEach((o) => {
          if (o.position) manual.set(o.id, o.position);
        });
        return { positions: manual };
      default:
        return hexGridLayout(ids);
    }
  }, [visibleOrganisms, layout]);

  // Filter edges to only show connections between visible organisms
  const visibleEdges = useMemo(() => {
    const visibleIds = new Set(visibleOrganisms.map((o) => o.id));
    return edges.filter(
      (e) => visibleIds.has(e.source) && visibleIds.has(e.target)
    );
  }, [edges, visibleOrganisms]);

  const handleSelect = useCallback(
    (id: string) => {
      setSelectedIds((prev) => {
        const next = prev.includes(id)
          ? prev.filter((i) => i !== id)
          : [...prev, id];
        onSelectionChange?.(next);
        return next;
      });
    },
    [onSelectionChange]
  );

  const handleSprawl = useCallback(
    (id: string) => {
      const next = [...sprawlStack, id];
      onSprawlChange?.(next);
    },
    [sprawlStack, onSprawlChange]
  );

  const handleCollapse = useCallback(
    (id: string) => {
      const index = sprawlStack.indexOf(id);
      if (index >= 0) {
        const next = sprawlStack.slice(0, index);
        onSprawlChange?.(next);
      }
    },
    [sprawlStack, onSprawlChange]
  );

  return (
    <group>
      {/* Render visible organisms */}
      {visibleOrganisms.map((org) => {
        const pos = positions.positions.get(org.id) ?? org.position ?? [0, 0, 0];
        return (
          <CrystallineOrganism
            key={org.id}
            {...org}
            position={pos}
            selected={selectedIds.includes(org.id)}
            hovered={hoveredId === org.id}
            onSelect={handleSelect}
            onSprawl={handleSprawl}
            onCollapse={handleCollapse}
            onHover={setHoveredId}
          />
        );
      })}

      {/* Render edges */}
      {visibleEdges.map((edge) => {
        const sourcePos = positions.positions.get(edge.source);
        const targetPos = positions.positions.get(edge.target);
        if (!sourcePos || !targetPos) return null;

        return (
          <LatticeEdge
            key={edge.id}
            edge={edge}
            sourcePosition={sourcePos}
            targetPosition={targetPos}
          />
        );
      })}
    </group>
  );
}
```

**Step 2: Commit lattice**

```bash
git add packages/bb-ui/src/primitives/three/CrystallineOrganism/OrganismLattice.tsx
git commit -m "feat(bb-ui): add OrganismLattice container with sprawl support

- Manages layout, selection, and hover state
- Filters visible organisms based on sprawl stack
- Supports hex-grid and manual layouts
- Renders edges between visible organisms"
```

---

### Task 4.3: Create LatticeEdge Component

**Files:**
- Create: `packages/bb-ui/src/primitives/three/CrystallineOrganism/LatticeEdge.tsx`

**Step 1: Create edge renderer**

```typescript
/**
 * LatticeEdge
 *
 * Connection edge between organisms with type-based styling.
 */

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type { LatticeEdgeProps } from "./types";
import { EDGE_STYLES, ORGANISM_COLORS } from "./constants";

export function LatticeEdge({
  edge,
  sourcePosition,
  targetPosition,
}: LatticeEdgeProps) {
  const lineRef = useRef<THREE.Line>(null);
  const style = EDGE_STYLES[edge.type];

  const points = useMemo(() => {
    return [
      new THREE.Vector3(...sourcePosition),
      new THREE.Vector3(...targetPosition),
    ];
  }, [sourcePosition, targetPosition]);

  const geometry = useMemo(() => {
    return new THREE.BufferGeometry().setFromPoints(points);
  }, [points]);

  // Get color based on edge type
  const color = useMemo(() => {
    switch (edge.type) {
      case "hierarchy":
        return ORGANISM_COLORS.kernel;
      case "data-flow":
        return ORGANISM_COLORS.task;
      case "dependency":
        return "#ffaa00";
      case "communication":
        return ORGANISM_COLORS.relay;
      case "speculative":
        return "#ffffff";
      default:
        return "#666666";
    }
  }, [edge.type]);

  // Animate pulse for communication edges
  useFrame(({ clock }) => {
    if (!lineRef.current) return;

    if (style.pulseGlow) {
      const t = clock.elapsedTime;
      const opacity = 0.3 + 0.2 * Math.sin(t * 3);
      (lineRef.current.material as THREE.LineBasicMaterial).opacity = opacity;
    }
  });

  return (
    <line ref={lineRef} geometry={geometry}>
      <lineBasicMaterial
        color={color}
        transparent
        opacity={0.4 * edge.strength}
        linewidth={style.lineWidth}
        blending={THREE.AdditiveBlending}
      />
    </line>
  );
}
```

**Step 2: Commit edge**

```bash
git add packages/bb-ui/src/primitives/three/CrystallineOrganism/LatticeEdge.tsx
git commit -m "feat(bb-ui): add LatticeEdge connection renderer

- Type-based color coding
- Strength affects opacity
- Pulse animation for communication edges
- Additive blending for glow effect"
```

---

### Task 4.4: Create Breadcrumb Component

**Files:**
- Create: `packages/bb-ui/src/primitives/three/CrystallineOrganism/Breadcrumb.tsx`

**Step 1: Create breadcrumb navigation**

```typescript
/**
 * Breadcrumb
 *
 * Navigation UI for sprawl stack.
 */

import { Html } from "@react-three/drei";
import { motion } from "framer-motion";

import type { BreadcrumbProps } from "./types";

export function Breadcrumb({ stack, labels, onNavigate }: BreadcrumbProps) {
  if (stack.length === 0) return null;

  const items = ["NEXUS", ...stack.map((id) => labels[id] || id)];

  return (
    <Html
      position={[-4, 3, 0]}
      style={{ pointerEvents: "auto" }}
      zIndexRange={[200, 0]}
    >
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-1 bg-black/80 backdrop-blur-md rounded-lg px-3 py-1.5 border border-white/10"
      >
        {items.map((item, i) => (
          <div key={i} className="flex items-center">
            {i > 0 && (
              <span className="text-white/30 mx-1 text-xs">&gt;</span>
            )}
            <button
              onClick={() => onNavigate(i - 1)} // -1 for NEXUS (clears stack)
              className={`
                text-xs font-mono uppercase tracking-wider
                transition-colors duration-150
                ${i === items.length - 1
                  ? "text-cyan-400 cursor-default"
                  : "text-white/60 hover:text-white cursor-pointer"
                }
              `}
              disabled={i === items.length - 1}
            >
              {item}
            </button>
          </div>
        ))}

        {/* Collapse button */}
        <button
          onClick={() => onNavigate(-1)}
          className="ml-2 text-white/40 hover:text-white text-xs"
          title="Collapse all"
        >
          ×
        </button>
      </motion.div>
    </Html>
  );
}
```

**Step 2: Update exports in index.ts**

Add to `packages/bb-ui/src/primitives/three/CrystallineOrganism/index.ts`:

```typescript
export { OrganismLattice } from "./OrganismLattice";
export { LatticeEdge } from "./LatticeEdge";
export { Breadcrumb } from "./Breadcrumb";
export * from "./layouts";
```

**Step 3: Commit breadcrumb and final exports**

```bash
git add packages/bb-ui/src/primitives/three/CrystallineOrganism/
git commit -m "feat(bb-ui): add Breadcrumb navigation and complete exports

- Breadcrumb shows sprawl path: NEXUS > KERNEL-01 > WC-01
- Click ancestor to collapse back
- Export all components from index"
```

---

## Phase 5: Integration Stories

### Task 5.1: Add Complete Lattice Story

**Files:**
- Modify: `packages/bb-ui/src/primitives/three/CrystallineOrganism/CrystallineOrganism.stories.tsx`

**Step 1: Add lattice story**

Add to the stories file:

```typescript
import { OrganismLattice } from "./OrganismLattice";
import { Breadcrumb } from "./Breadcrumb";
import type { LatticeEdge } from "./types";

export const FullLattice: StoryObj<typeof OrganismLattice> = {
  render: () => {
    const [sprawlStack, setSprawlStack] = useState<string[]>([]);

    const organisms: CrystallineOrganismProps[] = [
      {
        id: "kernel-01",
        type: "kernel",
        label: "Kernel-01",
        status: "healthy",
        activity: ACTIVITY_PRESETS.active,
        children: [
          { id: "wc-01", type: "workcell", label: "WC-01", status: "healthy", activity: ACTIVITY_PRESETS.active },
          { id: "wc-02", type: "workcell", label: "WC-02", status: "healthy", activity: ACTIVITY_PRESETS.busy },
          { id: "wc-03", type: "workcell", label: "WC-03", status: "degraded", activity: ACTIVITY_PRESETS.idle },
        ],
      },
      {
        id: "kernel-02",
        type: "kernel",
        label: "Kernel-02",
        status: "healthy",
        activity: ACTIVITY_PRESETS.idle,
        children: [
          { id: "agent-01", type: "agent", label: "Agent-01", status: "healthy", activity: ACTIVITY_PRESETS.active },
          { id: "agent-02", type: "agent", label: "Agent-02", status: "error", activity: ACTIVITY_PRESETS.error },
        ],
      },
      {
        id: "relay-01",
        type: "relay",
        label: "Relay-01",
        status: "healthy",
        activity: ACTIVITY_PRESETS.active,
      },
    ];

    const edges: LatticeEdge[] = [
      { id: "e1", source: "kernel-01", target: "kernel-02", type: "communication", strength: 0.8, bidirectional: true },
      { id: "e2", source: "kernel-01", target: "relay-01", type: "data-flow", strength: 0.6, bidirectional: false },
      { id: "e3", source: "kernel-02", target: "relay-01", type: "data-flow", strength: 0.6, bidirectional: false },
    ];

    const labels: Record<string, string> = {};
    const collectLabels = (orgs: CrystallineOrganismProps[]) => {
      orgs.forEach((o) => {
        if (o.label) labels[o.id] = o.label;
        if (o.children) collectLabels(o.children);
      });
    };
    collectLabels(organisms);

    const handleNavigate = (toIndex: number) => {
      if (toIndex < 0) {
        setSprawlStack([]);
      } else {
        setSprawlStack(sprawlStack.slice(0, toIndex + 1));
      }
    };

    return (
      <>
        <Breadcrumb
          stack={sprawlStack}
          labels={labels}
          onNavigate={handleNavigate}
        />
        <OrganismLattice
          organisms={organisms}
          edges={edges}
          layout="hex-grid"
          sprawlStack={sprawlStack}
          onSprawlChange={setSprawlStack}
        />
      </>
    );
  },
};

export const KernelWithWorkcells: StoryObj<typeof OrganismLattice> = {
  render: () => {
    const [sprawlStack, setSprawlStack] = useState<string[]>(["kernel-01"]);

    const workcells: CrystallineOrganismProps[] = [
      { id: "wc-01", type: "workcell", label: "WC-01", status: "healthy", activity: ACTIVITY_PRESETS.active },
      { id: "wc-02", type: "workcell", label: "WC-02", status: "healthy", activity: ACTIVITY_PRESETS.busy },
      { id: "wc-03", type: "workcell", label: "WC-03", status: "degraded", activity: ACTIVITY_PRESETS.idle },
      { id: "wc-04", type: "workcell", label: "WC-04", status: "error", activity: ACTIVITY_PRESETS.error },
      { id: "wc-05", type: "workcell", label: "WC-05", status: "offline", activity: ACTIVITY_PRESETS.offline },
    ];

    const organisms: CrystallineOrganismProps[] = [
      {
        id: "kernel-01",
        type: "kernel",
        label: "Kernel-01",
        status: "healthy",
        activity: ACTIVITY_PRESETS.active,
        children: workcells,
      },
    ];

    const edges: LatticeEdge[] = [
      { id: "e1", source: "wc-01", target: "wc-02", type: "dependency", strength: 0.5, bidirectional: false },
      { id: "e2", source: "wc-02", target: "wc-03", type: "dependency", strength: 0.5, bidirectional: false },
      { id: "e3", source: "wc-01", target: "wc-04", type: "data-flow", strength: 0.7, bidirectional: false },
    ];

    return (
      <>
        <Breadcrumb
          stack={sprawlStack}
          labels={{ "kernel-01": "Kernel-01" }}
          onNavigate={(i) => setSprawlStack(i < 0 ? [] : sprawlStack.slice(0, i + 1))}
        />
        <OrganismLattice
          organisms={organisms}
          edges={edges}
          layout="hex-grid"
          sprawlStack={sprawlStack}
          onSprawlChange={setSprawlStack}
        />
      </>
    );
  },
};
```

**Step 2: Run Storybook to verify**

Run: `cd packages/bb-ui && bun run storybook`
Expected: FullLattice story shows kernels, click to sprawl into workcells

**Step 3: Commit stories**

```bash
git add packages/bb-ui/src/primitives/three/CrystallineOrganism/CrystallineOrganism.stories.tsx
git commit -m "feat(bb-ui): add complete CrystallineOrganism lattice stories

- FullLattice: multi-kernel layout with edges and sprawl
- KernelWithWorkcells: pre-sprawled view of workcell children
- Breadcrumb navigation in both stories"
```

---

## Final Checklist

Run these commands to verify the implementation:

```bash
# Type check
cd packages/bb-ui && bun run build

# Lint
bun run lint

# Run Storybook
bun run storybook
```

**Quality gates:**
- [ ] TypeScript strict mode, no `any`
- [ ] All 6 platonic solids render correctly
- [ ] Facet materials respond to status changes
- [ ] Internal activity visible through glass shell
- [ ] Click organism with children → sprawl reveals children
- [ ] Breadcrumb navigation works
- [ ] Hex grid layout positions correctly
- [ ] Lattice edges render between organisms
