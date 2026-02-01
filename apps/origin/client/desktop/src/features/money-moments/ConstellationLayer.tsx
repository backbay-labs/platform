/**
 * ConstellationLayer - Financial history as stars in the Realm sky
 *
 * Each Money Moment creates a star in the sky dome:
 * - Brightness correlates to transaction amount
 * - Color indicates moment type (gold for purchases, blue for work orders, etc.)
 * - Position determined by time (chronological spiral)
 * - Stars can be grouped into named constellations with connecting lines
 */

import { useRef, useMemo, useCallback } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type {
  ConstellationStar,
  Constellation,
  ConstellationState,
  MoneyMomentType,
  MoneyMoment,
} from "./types";
import { MOMENT_TYPE_COLORS } from "./types";
import type { Vec3, Color } from "../realm/types";

// =============================================================================
// CONSTANTS
// =============================================================================

const SKY_DOME_RADIUS = 50;
const MIN_STAR_BRIGHTNESS = 0.3;
const MAX_STAR_BRIGHTNESS = 1.0;

// =============================================================================
// UTILITIES
// =============================================================================

function hslToThreeColor(color: Color): THREE.Color {
  return new THREE.Color().setHSL(color.h / 360, color.s, color.l);
}

/**
 * Calculate star position on sky dome using chronological spiral
 */
export function calculateStarPosition(
  timestamp: string,
  firstTimestamp: string,
  config: {
    startAngle: number;
    angleIncrementPerDay: number;
    radiusGrowthRate: number;
    elevationRange: [number, number];
  }
): Vec3 {
  const startDate = new Date(firstTimestamp).getTime();
  const starDate = new Date(timestamp).getTime();
  const daysSinceStart = (starDate - startDate) / (1000 * 60 * 60 * 24);

  // Spiral angle increases with time
  const angle = config.startAngle + daysSinceStart * config.angleIncrementPerDay;

  // Elevation varies within range (some randomness based on angle)
  const elevationT = (Math.sin(angle * 0.5) + 1) / 2;
  const elevation =
    config.elevationRange[0] + elevationT * (config.elevationRange[1] - config.elevationRange[0]);

  // Distance from center of dome
  const radius = SKY_DOME_RADIUS * (0.7 + config.radiusGrowthRate * Math.min(daysSinceStart / 365, 0.3));

  // Convert spherical to cartesian
  const x = radius * Math.cos(angle) * Math.cos(elevation);
  const y = radius * Math.sin(elevation);
  const z = radius * Math.sin(angle) * Math.cos(elevation);

  return { x, y, z };
}

/**
 * Calculate brightness from amount using logarithmic scale
 */
export function calculateBrightness(
  amountCents: number,
  minAmount: number,
  maxAmount: number,
  curve: "linear" | "logarithmic"
): number {
  if (amountCents <= minAmount) return MIN_STAR_BRIGHTNESS;
  if (amountCents >= maxAmount) return MAX_STAR_BRIGHTNESS;

  const range = maxAmount - minAmount;
  const normalized = (amountCents - minAmount) / range;

  if (curve === "logarithmic") {
    // Log scale makes smaller amounts more visible
    return MIN_STAR_BRIGHTNESS + (MAX_STAR_BRIGHTNESS - MIN_STAR_BRIGHTNESS) * Math.log10(1 + normalized * 9);
  }

  return MIN_STAR_BRIGHTNESS + (MAX_STAR_BRIGHTNESS - MIN_STAR_BRIGHTNESS) * normalized;
}

/**
 * Get amount from moment for brightness calculation
 */
export function getMomentAmount(moment: MoneyMoment): number {
  switch (moment.type) {
    case "marketplace_purchase":
      return moment.priceCents;
    case "first_creator_sale":
      return moment.revenueCents;
    case "work_order_completed":
      return moment.payoutCents;
    case "compute_job_completed":
      return moment.costCents;
    case "dispute_resolved":
      return moment.refundCents || 0;
    default:
      return 100; // Default for non-monetary moments
  }
}

// =============================================================================
// SINGLE STAR COMPONENT
// =============================================================================

interface StarProps {
  star: ConstellationStar;
  onClick?: (starId: string) => void;
}

function Star({ star, onClick }: StarProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Sprite>(null);
  const threeColor = useMemo(() => hslToThreeColor(star.color), [star.color]);

  // Twinkle animation
  useFrame((state) => {
    if (!meshRef.current || !glowRef.current) return;

    const twinkle = Math.sin(state.clock.elapsedTime * star.twinkleSpeed + star.position.x) * 0.3 + 0.7;
    const scale = star.size * twinkle;

    meshRef.current.scale.setScalar(scale);
    glowRef.current.scale.setScalar(scale * 3);

    const material = glowRef.current.material as THREE.SpriteMaterial;
    material.opacity = star.brightness * twinkle * 0.5;
  });

  const handleClick = useCallback(() => {
    onClick?.(star.id);
  }, [onClick, star.id]);

  return (
    <group position={[star.position.x, star.position.y, star.position.z]}>
      {/* Core star */}
      <mesh ref={meshRef} onClick={handleClick}>
        <sphereGeometry args={[0.15 * star.size, 8, 8]} />
        <meshBasicMaterial color={threeColor} transparent opacity={star.brightness} />
      </mesh>

      {/* Glow sprite */}
      <sprite ref={glowRef}>
        <spriteMaterial
          color={threeColor}
          transparent
          opacity={star.brightness * 0.5}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </sprite>
    </group>
  );
}

// =============================================================================
// CONSTELLATION LINES
// =============================================================================

interface ConstellationLinesProps {
  constellation: Constellation;
  stars: ConstellationStar[];
}

function ConstellationLines({ constellation, stars }: ConstellationLinesProps) {
  const linesRef = useRef<THREE.LineSegments>(null);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions: number[] = [];

    for (const [fromId, toId] of constellation.lines) {
      const fromStar = stars.find((s) => s.id === fromId);
      const toStar = stars.find((s) => s.id === toId);

      if (fromStar && toStar) {
        positions.push(fromStar.position.x, fromStar.position.y, fromStar.position.z);
        positions.push(toStar.position.x, toStar.position.y, toStar.position.z);
      }
    }

    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    return geo;
  }, [constellation.lines, stars]);

  // Subtle animation
  useFrame((state) => {
    if (!linesRef.current) return;
    const material = linesRef.current.material as THREE.LineBasicMaterial;
    material.opacity = 0.3 + Math.sin(state.clock.elapsedTime * 0.5) * 0.1;
  });

  if (constellation.lines.length === 0) return null;

  return (
    <lineSegments ref={linesRef} geometry={geometry}>
      <lineBasicMaterial color="#ffffff" transparent opacity={0.3} blending={THREE.AdditiveBlending} />
    </lineSegments>
  );
}

// =============================================================================
// CONSTELLATION LABEL
// =============================================================================

interface ConstellationLabelProps {
  constellation: Constellation;
  stars: ConstellationStar[];
}

function ConstellationLabel({ constellation, stars }: ConstellationLabelProps) {
  // Calculate center position from constellation stars
  const centerPosition = useMemo(() => {
    const constellationStars = stars.filter((s) => constellation.starIds.includes(s.id));
    if (constellationStars.length === 0) return { x: 0, y: 0, z: 0 };

    const sum = constellationStars.reduce(
      (acc, star) => ({
        x: acc.x + star.position.x,
        y: acc.y + star.position.y,
        z: acc.z + star.position.z,
      }),
      { x: 0, y: 0, z: 0 }
    );

    return {
      x: sum.x / constellationStars.length,
      y: sum.y / constellationStars.length + 2, // Offset above center
      z: sum.z / constellationStars.length,
    };
  }, [constellation.starIds, stars]);

  // For now, just render a small marker - full text would need @react-three/drei Text
  return (
    <sprite position={[centerPosition.x, centerPosition.y, centerPosition.z]} scale={[1, 0.5, 1]}>
      <spriteMaterial color="#ffffff" transparent opacity={0.4} />
    </sprite>
  );
}

// =============================================================================
// OPTIMIZED STAR FIELD (for many stars)
// =============================================================================

interface StarFieldProps {
  stars: ConstellationStar[];
}

function StarField({ stars }: StarFieldProps) {
  const pointsRef = useRef<THREE.Points>(null);

  const { geometry, colors } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(stars.length * 3);
    const colorsArray = new Float32Array(stars.length * 3);
    const sizes = new Float32Array(stars.length);

    stars.forEach((star, i) => {
      positions[i * 3] = star.position.x;
      positions[i * 3 + 1] = star.position.y;
      positions[i * 3 + 2] = star.position.z;

      const color = hslToThreeColor(star.color);
      colorsArray[i * 3] = color.r;
      colorsArray[i * 3 + 1] = color.g;
      colorsArray[i * 3 + 2] = color.b;

      sizes[i] = star.size * star.brightness * 2;
    });

    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colorsArray, 3));
    geo.setAttribute("size", new THREE.BufferAttribute(sizes, 1));

    return { geometry: geo, colors: colorsArray };
  }, [stars]);

  // Twinkle animation for all stars
  useFrame((state) => {
    if (!pointsRef.current) return;
    const sizes = pointsRef.current.geometry.attributes.size;

    for (let i = 0; i < stars.length; i++) {
      const star = stars[i];
      const twinkle = Math.sin(state.clock.elapsedTime * star.twinkleSpeed + i) * 0.3 + 0.7;
      (sizes.array as Float32Array)[i] = star.size * star.brightness * 2 * twinkle;
    }
    sizes.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial size={0.5} vertexColors transparent opacity={0.9} sizeAttenuation blending={THREE.AdditiveBlending} />
    </points>
  );
}

// =============================================================================
// MAIN CONSTELLATION LAYER
// =============================================================================

interface ConstellationLayerProps {
  state: ConstellationState;
  onStarClick?: (starId: string) => void;
  debug?: boolean;
}

/**
 * ConstellationLayer - Add to Realm scene to show financial history as stars
 *
 * Usage:
 * ```tsx
 * <Canvas>
 *   <ConstellationLayer
 *     state={constellationState}
 *     onStarClick={(id) => console.log("Star clicked:", id)}
 *   />
 * </Canvas>
 * ```
 */
export function ConstellationLayer({ state, onStarClick, debug = false }: ConstellationLayerProps) {
  const { stars, constellations } = state;

  // Use optimized star field for many stars, individual stars for few
  const useOptimizedField = stars.length > 50;

  return (
    <group name="constellation-layer">
      {/* Stars */}
      {useOptimizedField ? (
        <StarField stars={stars} />
      ) : (
        stars.map((star) => <Star key={star.id} star={star} onClick={onStarClick} />)
      )}

      {/* Constellation lines and labels */}
      {constellations.map((constellation) => (
        <group key={constellation.id}>
          <ConstellationLines constellation={constellation} stars={stars} />
          <ConstellationLabel constellation={constellation} stars={stars} />
        </group>
      ))}

      {/* Debug: Show sky dome outline */}
      {debug && (
        <mesh>
          <sphereGeometry args={[SKY_DOME_RADIUS, 32, 32]} />
          <meshBasicMaterial color="#333333" wireframe transparent opacity={0.1} side={THREE.BackSide} />
        </mesh>
      )}
    </group>
  );
}

// =============================================================================
// STAR CREATION HELPER
// =============================================================================

/**
 * Create a new star from a Money Moment
 */
export function createStarFromMoment(
  moment: MoneyMoment,
  momentId: string,
  existingStars: ConstellationStar[],
  config: ConstellationState["config"]
): ConstellationStar {
  const timestamp = new Date().toISOString();
  const firstTimestamp = existingStars.length > 0 ? existingStars[0].momentTimestamp : timestamp;

  const position = calculateStarPosition(timestamp, firstTimestamp, config.spiralConfig);
  const amountCents = getMomentAmount(moment);
  const brightness = calculateBrightness(
    amountCents,
    config.brightnessScale.minAmountCents,
    config.brightnessScale.maxAmountCents,
    config.brightnessScale.curve
  );

  return {
    id: `star-${momentId}-${Date.now()}`,
    momentId,
    momentType: moment.type,
    momentTimestamp: timestamp,
    amountCents,
    position,
    brightness,
    color: MOMENT_TYPE_COLORS[moment.type] || { h: 0, s: 0, l: 0.8 },
    size: 0.8 + brightness * 0.4, // Size correlates with brightness
    twinkleSpeed: 1 + Math.random() * 2, // Random twinkle speed
  };
}

// =============================================================================
// DEFAULT CONFIG
// =============================================================================

export const DEFAULT_CONSTELLATION_CONFIG: ConstellationState["config"] = {
  positionAlgorithm: "chronological_spiral",
  spiralConfig: {
    startAngle: 0,
    angleIncrementPerDay: 0.1, // ~36 degrees per day
    radiusGrowthRate: 0.1,
    elevationRange: [0.2, 0.8], // 20% to 80% up the dome
  },
  brightnessScale: {
    minAmountCents: 100, // $1
    maxAmountCents: 100000, // $1000
    curve: "logarithmic",
  },
  colorByMomentType: MOMENT_TYPE_COLORS,
  maxStarsVisible: 500,
};
