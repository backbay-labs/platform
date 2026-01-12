/**
 * FinancialStrataLayer - Geological visualization of financial history
 *
 * Encodes financial history as visible layers in Realm terrain:
 * - Each month/period becomes a geological stratum
 * - Color indicates profit (green) vs loss (red)
 * - Texture varies with activity level and volatility
 * - "Fossils" mark significant moments embedded in layers
 *
 * Cross-section view allows exploring historical periods.
 */

import { useRef, useMemo, useState, useCallback } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Vec3, Color } from "../realm/types";
import type { MoneyMoment, MoneyMomentType } from "./types";

// =============================================================================
// TYPES
// =============================================================================

export interface FinancialStratum {
  id: string;
  /** Time period */
  period: {
    start: string;
    end: string;
    label: string;
  };
  /** Position in terrain */
  depth: number;
  thickness: number;
  /** Metrics */
  metrics: {
    totalRevenueCents: number;
    totalExpensesCents: number;
    netFlowCents: number;
    transactionCount: number;
    bySource: Record<string, number>;
  };
  /** Visual */
  color: Color;
  texture: StratumTexture;
  opacity: number;
  /** Embedded moments */
  fossils: StratumFossil[];
}

export type StratumTexture =
  | "smooth"      // Profitable, stable
  | "crystalline" // High growth
  | "rocky"       // Volatile
  | "sediment"    // Low activity
  | "volcanic";   // Major events

export interface StratumFossil {
  id: string;
  momentId: string;
  momentType: MoneyMomentType;
  /** Position within stratum */
  localPosition: Vec3;
  /** Visual */
  fossilType: "crystal" | "shell" | "imprint" | "artifact";
  scale: number;
  rotation: Vec3;
  /** Interaction */
  tooltip: string;
}

export interface StrataState {
  strata: FinancialStratum[];
  crossSectionEnabled: boolean;
  crossSectionPosition: number;
  highlightedStratumId: string | null;
}

// =============================================================================
// UTILITIES
// =============================================================================

function hslToThreeColor(color: Color): THREE.Color {
  return new THREE.Color().setHSL(color.h / 360, color.s, color.l);
}

/**
 * Calculate stratum color based on net flow
 */
function calculateStratumColor(netFlowCents: number): Color {
  if (netFlowCents > 10000) {
    // Strong profit - bright green
    return { h: 120, s: 0.7, l: 0.5 };
  } else if (netFlowCents > 0) {
    // Mild profit - light green
    return { h: 100, s: 0.5, l: 0.6 };
  } else if (netFlowCents > -5000) {
    // Mild loss - yellow/orange
    return { h: 40, s: 0.6, l: 0.5 };
  } else {
    // Strong loss - red
    return { h: 0, s: 0.6, l: 0.4 };
  }
}

/**
 * Determine texture based on activity and volatility
 */
function determineStratumTexture(
  transactionCount: number,
  netFlowCents: number,
  hasSignificantEvent: boolean
): StratumTexture {
  if (hasSignificantEvent) return "volcanic";
  if (transactionCount < 5) return "sediment";
  if (netFlowCents > 50000) return "crystalline";
  if (Math.abs(netFlowCents) > 20000) return "rocky";
  return "smooth";
}

/**
 * Generate stratum from historical data
 */
export function generateStratum(
  period: { start: string; end: string; label: string },
  moments: MoneyMoment[],
  depth: number
): FinancialStratum {
  // Calculate metrics
  let totalRevenueCents = 0;
  let totalExpensesCents = 0;
  const bySource: Record<string, number> = {};

  const fossils: StratumFossil[] = [];
  let hasSignificantEvent = false;

  for (const moment of moments) {
    const amount = getMomentAmount(moment);
    const isRevenue = isRevenueMoment(moment.type);

    if (isRevenue) {
      totalRevenueCents += amount;
    } else {
      totalExpensesCents += amount;
    }

    bySource[moment.type] = (bySource[moment.type] || 0) + amount;

    // Check for significant events
    if (moment.type === "first_creator_sale" || moment.type === "subscription_upgraded") {
      hasSignificantEvent = true;
    }

    // Create fossil for large transactions
    if (amount > 10000 || moment.type === "first_creator_sale") {
      fossils.push(createFossil(moment, fossils.length));
    }
  }

  const netFlowCents = totalRevenueCents - totalExpensesCents;
  const transactionCount = moments.length;

  return {
    id: `stratum-${period.start}`,
    period,
    depth,
    thickness: Math.max(0.3, Math.min(1.5, transactionCount / 20)),
    metrics: {
      totalRevenueCents,
      totalExpensesCents,
      netFlowCents,
      transactionCount,
      bySource,
    },
    color: calculateStratumColor(netFlowCents),
    texture: determineStratumTexture(transactionCount, netFlowCents, hasSignificantEvent),
    opacity: 0.8,
    fossils,
  };
}

function getMomentAmount(moment: MoneyMoment): number {
  switch (moment.type) {
    case "marketplace_purchase":
      return moment.priceCents;
    case "first_creator_sale":
      return moment.revenueCents;
    case "work_order_completed":
      return moment.payoutCents;
    case "compute_job_completed":
      return moment.costCents;
    default:
      return 100;
  }
}

function isRevenueMoment(type: MoneyMomentType): boolean {
  return ["work_order_completed", "first_creator_sale"].includes(type);
}

function createFossil(moment: MoneyMoment, index: number): StratumFossil {
  const fossilTypes: StratumFossil["fossilType"][] = ["crystal", "shell", "imprint", "artifact"];

  return {
    id: `fossil-${index}`,
    momentId: `moment-${index}`,
    momentType: moment.type,
    localPosition: {
      x: (Math.random() - 0.5) * 4,
      y: Math.random() * 0.5,
      z: (Math.random() - 0.5) * 4,
    },
    fossilType: fossilTypes[index % fossilTypes.length],
    scale: 0.2 + Math.random() * 0.3,
    rotation: {
      x: Math.random() * Math.PI,
      y: Math.random() * Math.PI,
      z: Math.random() * Math.PI,
    },
    tooltip: `${moment.type}: $${(getMomentAmount(moment) / 100).toFixed(2)}`,
  };
}

// =============================================================================
// SINGLE STRATUM COMPONENT
// =============================================================================

interface StratumMeshProps {
  stratum: FinancialStratum;
  position: Vec3;
  highlighted: boolean;
  crossSectionMode: boolean;
  crossSectionX: number;
  onHover?: (id: string | null) => void;
  onClick?: (id: string) => void;
}

function StratumMesh({
  stratum,
  position,
  highlighted,
  crossSectionMode,
  crossSectionX,
  onHover,
  onClick,
}: StratumMeshProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const threeColor = useMemo(() => hslToThreeColor(stratum.color), [stratum.color]);

  // Create geometry based on texture type
  const geometry = useMemo(() => {
    const width = 8;
    const height = stratum.thickness;
    const depth = 8;

    const geo = new THREE.BoxGeometry(width, height, depth, 8, 2, 8);

    // Displace vertices based on texture type
    const positions = geo.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const y = positions.getY(i);
      const z = positions.getZ(i);

      let displacement = 0;

      switch (stratum.texture) {
        case "rocky":
          displacement = Math.sin(x * 2) * Math.cos(z * 2) * 0.15;
          break;
        case "crystalline":
          displacement = Math.abs(Math.sin(x * 4 + z * 4)) * 0.1;
          break;
        case "volcanic":
          displacement = Math.random() * 0.2 - 0.1;
          break;
        case "sediment":
          displacement = Math.sin(x * 0.5) * 0.05;
          break;
        default:
          displacement = 0;
      }

      // Only displace top face
      if (y > 0) {
        positions.setY(i, y + displacement);
      }
    }

    geo.computeVertexNormals();
    return geo;
  }, [stratum.thickness, stratum.texture]);

  // Cross-section clipping
  const clippingPlane = useMemo(() => {
    if (!crossSectionMode) return null;
    return new THREE.Plane(new THREE.Vector3(-1, 0, 0), crossSectionX);
  }, [crossSectionMode, crossSectionX]);

  // Animation
  useFrame((state) => {
    if (!meshRef.current) return;

    if (highlighted) {
      const pulse = Math.sin(state.clock.elapsedTime * 3) * 0.02;
      meshRef.current.position.y = position.y + pulse;
    }
  });

  return (
    <mesh
      ref={meshRef}
      position={[position.x, position.y, position.z]}
      geometry={geometry}
      onPointerOver={() => onHover?.(stratum.id)}
      onPointerOut={() => onHover?.(null)}
      onClick={() => onClick?.(stratum.id)}
    >
      <meshStandardMaterial
        color={threeColor}
        transparent
        opacity={stratum.opacity}
        roughness={stratum.texture === "crystalline" ? 0.2 : 0.7}
        metalness={stratum.texture === "crystalline" ? 0.5 : 0.1}
        emissive={highlighted ? threeColor : undefined}
        emissiveIntensity={highlighted ? 0.3 : 0}
        clippingPlanes={clippingPlane ? [clippingPlane] : undefined}
        clipShadows={crossSectionMode}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

// =============================================================================
// FOSSIL COMPONENT
// =============================================================================

interface FossilMeshProps {
  fossil: StratumFossil;
  stratumPosition: Vec3;
  onClick?: (fossil: StratumFossil) => void;
}

function FossilMesh({ fossil, stratumPosition, onClick }: FossilMeshProps) {
  const meshRef = useRef<THREE.Mesh>(null);

  // Different geometry for each fossil type
  const geometry = useMemo(() => {
    switch (fossil.fossilType) {
      case "crystal":
        return new THREE.OctahedronGeometry(fossil.scale, 0);
      case "shell":
        return new THREE.TorusKnotGeometry(fossil.scale * 0.5, fossil.scale * 0.2, 32, 8);
      case "imprint":
        return new THREE.RingGeometry(fossil.scale * 0.3, fossil.scale, 6);
      case "artifact":
        return new THREE.TetrahedronGeometry(fossil.scale, 0);
    }
  }, [fossil.fossilType, fossil.scale]);

  // Sparkle animation
  useFrame((state) => {
    if (!meshRef.current) return;
    const sparkle = Math.sin(state.clock.elapsedTime * 2 + fossil.localPosition.x) * 0.5 + 0.5;
    const material = meshRef.current.material as THREE.MeshStandardMaterial;
    material.emissiveIntensity = sparkle * 0.5;
  });

  const position: [number, number, number] = [
    stratumPosition.x + fossil.localPosition.x,
    stratumPosition.y + fossil.localPosition.y,
    stratumPosition.z + fossil.localPosition.z,
  ];

  const rotation: [number, number, number] = [
    fossil.rotation.x,
    fossil.rotation.y,
    fossil.rotation.z,
  ];

  return (
    <mesh
      ref={meshRef}
      position={position}
      rotation={rotation}
      geometry={geometry}
      onClick={() => onClick?.(fossil)}
    >
      <meshStandardMaterial
        color="#FFD700"
        emissive="#FFD700"
        emissiveIntensity={0.3}
        metalness={0.8}
        roughness={0.2}
      />
    </mesh>
  );
}

// =============================================================================
// CROSS-SECTION INDICATOR
// =============================================================================

interface CrossSectionIndicatorProps {
  position: number;
  height: number;
}

function CrossSectionIndicator({ position, height }: CrossSectionIndicatorProps) {
  return (
    <mesh position={[position, height / 2, 0]}>
      <boxGeometry args={[0.1, height, 10]} />
      <meshBasicMaterial color="#00FFFF" transparent opacity={0.3} />
    </mesh>
  );
}

// =============================================================================
// MAIN LAYER
// =============================================================================

interface FinancialStrataLayerProps {
  state: StrataState;
  basePosition?: Vec3;
  onStratumClick?: (stratum: FinancialStratum) => void;
  onFossilClick?: (fossil: StratumFossil) => void;
  debug?: boolean;
}

/**
 * FinancialStrataLayer - Add to Realm scene for geological history visualization
 *
 * Usage:
 * ```tsx
 * <Canvas>
 *   <FinancialStrataLayer
 *     state={strataState}
 *     onStratumClick={(stratum) => console.log(stratum.period.label)}
 *   />
 * </Canvas>
 * ```
 */
export function FinancialStrataLayer({
  state,
  basePosition = { x: 0, y: -2, z: 0 },
  onStratumClick,
  onFossilClick,
  debug = false,
}: FinancialStrataLayerProps) {
  const [hoveredStratum, setHoveredStratum] = useState<string | null>(null);

  const handleStratumClick = useCallback(
    (id: string) => {
      const stratum = state.strata.find((s) => s.id === id);
      if (stratum) onStratumClick?.(stratum);
    },
    [state.strata, onStratumClick]
  );

  // Calculate cumulative depths
  const strataWithPositions = useMemo(() => {
    let cumulativeDepth = 0;
    return state.strata.map((stratum) => {
      const position: Vec3 = {
        x: basePosition.x,
        y: basePosition.y - cumulativeDepth - stratum.thickness / 2,
        z: basePosition.z,
      };
      cumulativeDepth += stratum.thickness + 0.1; // Small gap between layers
      return { stratum, position };
    });
  }, [state.strata, basePosition]);

  const totalHeight = strataWithPositions.reduce(
    (sum, { stratum }) => sum + stratum.thickness + 0.1,
    0
  );

  return (
    <group name="financial-strata-layer">
      {/* Enable local clipping */}
      {state.crossSectionEnabled && (
        <CrossSectionIndicator position={state.crossSectionPosition} height={totalHeight} />
      )}

      {/* Render strata */}
      {strataWithPositions.map(({ stratum, position }) => (
        <group key={stratum.id}>
          <StratumMesh
            stratum={stratum}
            position={position}
            highlighted={hoveredStratum === stratum.id || state.highlightedStratumId === stratum.id}
            crossSectionMode={state.crossSectionEnabled}
            crossSectionX={state.crossSectionPosition}
            onHover={setHoveredStratum}
            onClick={handleStratumClick}
          />

          {/* Render fossils */}
          {stratum.fossils.map((fossil) => (
            <FossilMesh
              key={fossil.id}
              fossil={fossil}
              stratumPosition={position}
              onClick={onFossilClick}
            />
          ))}
        </group>
      ))}

      {/* Debug indicator */}
      {debug && (
        <mesh position={[basePosition.x, basePosition.y + 0.5, basePosition.z]}>
          <sphereGeometry args={[0.2, 8, 8]} />
          <meshBasicMaterial color="magenta" wireframe />
        </mesh>
      )}
    </group>
  );
}

// =============================================================================
// HOOK FOR GENERATING STRATA FROM MOMENT HISTORY
// =============================================================================

export interface UseFinancialStrataOptions {
  /** All historical moments */
  moments: MoneyMoment[];
  /** How to group moments: "month" | "quarter" | "year" */
  groupBy?: "month" | "quarter" | "year";
}

/**
 * Hook to generate strata from moment history
 */
export function useFinancialStrata(options: UseFinancialStrataOptions): StrataState {
  const { moments, groupBy = "month" } = options;

  const strata = useMemo(() => {
    if (moments.length === 0) return [];

    // Group moments by period
    const groups = new Map<string, MoneyMoment[]>();

    for (const moment of moments) {
      // Use current date as timestamp for now (would come from moment in real impl)
      const date = new Date();
      let key: string;
      let label: string;

      if (groupBy === "month") {
        key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
        label = date.toLocaleDateString("en-US", { year: "numeric", month: "long" });
      } else if (groupBy === "quarter") {
        const quarter = Math.floor(date.getMonth() / 3) + 1;
        key = `${date.getFullYear()}-Q${quarter}`;
        label = `Q${quarter} ${date.getFullYear()}`;
      } else {
        key = `${date.getFullYear()}`;
        label = `${date.getFullYear()}`;
      }

      const existing = groups.get(key) || [];
      existing.push(moment);
      groups.set(key, existing);
    }

    // Generate strata
    const result: FinancialStratum[] = [];
    let depth = 0;

    for (const [key, periodMoments] of groups.entries()) {
      const parts = key.split("-");
      const year = parseInt(parts[0]);
      const monthOrQuarter = parts[1];

      let start: string;
      let end: string;

      if (groupBy === "month") {
        const month = parseInt(monthOrQuarter) - 1;
        start = new Date(year, month, 1).toISOString();
        end = new Date(year, month + 1, 0).toISOString();
      } else if (groupBy === "quarter") {
        const quarter = parseInt(monthOrQuarter.replace("Q", ""));
        start = new Date(year, (quarter - 1) * 3, 1).toISOString();
        end = new Date(year, quarter * 3, 0).toISOString();
      } else {
        start = new Date(year, 0, 1).toISOString();
        end = new Date(year, 11, 31).toISOString();
      }

      const stratum = generateStratum(
        { start, end, label: key },
        periodMoments,
        depth
      );
      result.push(stratum);
      depth += stratum.thickness + 0.1;
    }

    return result;
  }, [moments, groupBy]);

  return {
    strata,
    crossSectionEnabled: false,
    crossSectionPosition: 0,
    highlightedStratumId: null,
  };
}
