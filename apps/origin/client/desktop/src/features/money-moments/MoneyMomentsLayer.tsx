/**
 * MoneyMomentsLayer - 3D effect renderer for Money Moments
 *
 * This component renders active effects in the Realm 3D scene.
 * It processes the effect queue from MoneyMomentsContext and
 * displays EmergenceEffects, energy streams, sky events, etc.
 */

import { useRef, useMemo, useEffect } from "react";
import { useFrame, extend } from "@react-three/fiber";
import { useMoneyMoments } from "./MoneyMomentsContext";
import type { RealmEffectConfig } from "./types";
import type { Vec3, Color } from "../realm/types";
import * as THREE from "three";

// =============================================================================
// UTILITIES
// =============================================================================

/** Convert our Color type to Three.js Color */
function hslToThreeColor(color: Color): THREE.Color {
  return new THREE.Color().setHSL(color.h / 360, color.s, color.l);
}

/** Convert Vec3 to Three.js Vector3 */
function vecToThree(v: Vec3): THREE.Vector3 {
  return new THREE.Vector3(v.x, v.y, v.z);
}

/** Generate random positions on a sphere */
function generateSpherePositions(count: number, radius: number): Float32Array {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const r = radius * (0.5 + Math.random() * 0.5);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);
  }
  return positions;
}

// =============================================================================
// EMERGENCE EFFECT COMPONENT
// =============================================================================

interface EmergenceEffectProps {
  position: Vec3;
  color: Color;
  duration: number;
  scale: number;
  onComplete?: () => void;
}

function EmergenceEffectMesh({
  position,
  color,
  duration,
  scale,
  onComplete,
}: EmergenceEffectProps) {
  const groupRef = useRef<THREE.Group>(null);
  const pointsRef = useRef<THREE.Points>(null);
  const threeColor = useMemo(() => hslToThreeColor(color), [color]);
  const startTime = useRef(Date.now());
  const completedRef = useRef(false);

  // Create geometry with positions
  const pointsGeometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = generateSpherePositions(50, 1);
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);

  useFrame(() => {
    if (!groupRef.current) return;
    if (completedRef.current) return;

    const elapsed = Date.now() - startTime.current;
    const progress = Math.min(elapsed / duration, 1);

    const group = groupRef.current;

    if (progress < 0.2) {
      const t = progress / 0.2;
      group.scale.setScalar(t * scale * 0.5);
      group.rotation.y = t * Math.PI * 2;
    } else if (progress < 0.4) {
      const t = (progress - 0.2) / 0.2;
      group.scale.set(scale * 0.5, scale * (0.5 + t * 2), scale * 0.5);
      group.rotation.y = Math.PI * 2 + t * Math.PI;
    } else if (progress < 0.8) {
      const t = (progress - 0.4) / 0.4;
      group.scale.setScalar(scale * (1 - t * 0.3 + 0.3));
      group.rotation.y = Math.PI * 3 + t * Math.PI * 0.5;
    } else {
      const t = (progress - 0.8) / 0.2;
      group.scale.setScalar(scale * (1 + Math.sin(t * Math.PI * 4) * 0.1));
    }

    if (progress >= 1 && onComplete && !completedRef.current) {
      completedRef.current = true;
      onComplete();
    }
  });

  return (
    <group ref={groupRef} position={[position.x, position.y, position.z]}>
      {/* Core glow */}
      <mesh>
        <sphereGeometry args={[0.3, 16, 16]} />
        <meshBasicMaterial color={threeColor} transparent opacity={0.8} />
      </mesh>

      {/* Outer ring */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.6, 0.05, 8, 32]} />
        <meshBasicMaterial color={threeColor} transparent opacity={0.6} />
      </mesh>

      {/* Particle points */}
      <points ref={pointsRef} geometry={pointsGeometry}>
        <pointsMaterial color={threeColor} size={0.05} transparent opacity={0.7} />
      </points>
    </group>
  );
}

// =============================================================================
// ENERGY STREAM COMPONENT
// =============================================================================

interface EnergyStreamProps {
  origin: Vec3;
  target: Vec3;
  color: Color;
  intensity: number;
  duration: number;
  onComplete?: () => void;
}

function EnergyStreamMesh({
  origin,
  target,
  color,
  intensity,
  duration,
  onComplete,
}: EnergyStreamProps) {
  const lineRef = useRef<THREE.Line>(null);
  const startTime = useRef(Date.now());
  const threeColor = useMemo(() => hslToThreeColor(color), [color]);
  const completedRef = useRef(false);

  // Create line geometry
  const lineGeometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const points: number[] = [];
    const o = vecToThree(origin);
    const t = vecToThree(target);
    const segments = 20;

    for (let i = 0; i <= segments; i++) {
      const progress = i / segments;
      const point = new THREE.Vector3().lerpVectors(o, t, progress);
      // Add curve
      point.y += Math.sin(progress * Math.PI) * 2;
      points.push(point.x, point.y, point.z);
    }

    geo.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    return geo;
  }, [origin, target]);

  // Create material
  const lineMaterial = useMemo(() => {
    return new THREE.LineBasicMaterial({
      color: threeColor,
      transparent: true,
      opacity: intensity,
    });
  }, [threeColor, intensity]);

  useFrame(() => {
    if (!lineRef.current) return;
    if (completedRef.current) return;

    const elapsed = Date.now() - startTime.current;
    const progress = Math.min(elapsed / duration, 1);

    const material = lineRef.current.material as THREE.LineBasicMaterial;
    material.opacity = (1 - progress) * intensity;

    if (progress >= 1 && onComplete && !completedRef.current) {
      completedRef.current = true;
      onComplete();
    }
  });

  return <primitive object={new THREE.Line(lineGeometry, lineMaterial)} ref={lineRef} />;
}

// =============================================================================
// SKY EVENT COMPONENT
// =============================================================================

interface SkyEventProps {
  type: "aurora" | "meteor_shower" | "nebula_bloom" | "constellation";
  intensity: number;
  duration: number;
  color?: Color;
  onComplete?: () => void;
}

function SkyEventMesh({ type, intensity, duration, color, onComplete }: SkyEventProps) {
  const groupRef = useRef<THREE.Group>(null);
  const startTime = useRef(Date.now());
  const threeColor = useMemo(
    () => (color ? hslToThreeColor(color) : new THREE.Color(0.5, 0.3, 0.8)),
    [color]
  );
  const completedRef = useRef(false);

  // Create points geometry for meteor shower and constellation
  const pointsGeometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const count = type === "meteor_shower" ? 30 : 20;
    const pos = new Float32Array(count * 3);

    if (type === "meteor_shower") {
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 30;
        pos[i * 3 + 1] = 10 + Math.random() * 10;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 30;
      }
    } else {
      // constellation
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        pos[i * 3] = Math.cos(angle) * 10;
        pos[i * 3 + 1] = 15 + Math.sin(i * 0.5) * 3;
        pos[i * 3 + 2] = Math.sin(angle) * 10;
      }
    }

    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return geo;
  }, [type]);

  useFrame(() => {
    if (!groupRef.current) return;
    if (completedRef.current) return;

    const elapsed = Date.now() - startTime.current;
    const progress = Math.min(elapsed / duration, 1);

    // Fade in and out
    const opacity =
      progress < 0.2
        ? progress / 0.2
        : progress > 0.8
        ? (1 - progress) / 0.2
        : 1;

    groupRef.current.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.Points) {
        const mat = child.material as THREE.Material & { opacity?: number };
        if (mat.opacity !== undefined) {
          mat.opacity = opacity * intensity;
        }
      }
    });

    if (progress >= 1 && onComplete && !completedRef.current) {
      completedRef.current = true;
      onComplete();
    }
  });

  // Render different visuals based on type
  const renderContent = () => {
    switch (type) {
      case "aurora":
        return (
          <mesh position={[0, 15, -20]} rotation={[0.3, 0, 0]}>
            <planeGeometry args={[40, 10, 20, 10]} />
            <meshBasicMaterial
              color={threeColor}
              transparent
              opacity={0.3}
              side={THREE.DoubleSide}
            />
          </mesh>
        );

      case "meteor_shower":
      case "constellation":
        return (
          <points geometry={pointsGeometry}>
            <pointsMaterial
              color={threeColor}
              size={type === "meteor_shower" ? 0.2 : 0.15}
              transparent
              opacity={intensity}
            />
          </points>
        );

      case "nebula_bloom":
        return (
          <mesh position={[0, 12, 0]}>
            <sphereGeometry args={[8, 16, 16]} />
            <meshBasicMaterial
              color={threeColor}
              transparent
              opacity={0.2}
              side={THREE.BackSide}
            />
          </mesh>
        );
    }
  };

  return <group ref={groupRef}>{renderContent()}</group>;
}

// =============================================================================
// MAIN LAYER COMPONENT
// =============================================================================

interface MoneyMomentsLayerProps {
  /** Enable debug logging */
  debug?: boolean;
}

/**
 * MoneyMomentsLayer - Add this to your Realm 3D scene
 *
 * Usage:
 * ```tsx
 * <Canvas>
 *   <MoneyMomentsProvider>
 *     <RealmScene />
 *     <MoneyMomentsLayer />
 *   </MoneyMomentsProvider>
 * </Canvas>
 * ```
 */
export function MoneyMomentsLayer({ debug = false }: MoneyMomentsLayerProps) {
  const { state, removeEffect } = useMoneyMoments();

  // Handle effect completion
  const handleEffectComplete = (index: number) => {
    if (debug) {
      console.log("[MoneyMomentsLayer] Effect complete:", index);
    }
    removeEffect(index);
  };

  // Render active effects
  return (
    <group name="money-moments-layer">
      {state.activeEffects.map((effect, index) => {
        switch (effect.type) {
          case "emergence":
            return (
              <EmergenceEffectMesh
                key={`emergence-${index}-${Date.now()}`}
                position={effect.config.position}
                color={effect.config.color}
                duration={effect.config.duration}
                scale={effect.config.scale}
                onComplete={() => handleEffectComplete(index)}
              />
            );

          case "energy_stream":
            return (
              <EnergyStreamMesh
                key={`stream-${index}-${Date.now()}`}
                origin={effect.config.origin}
                target={effect.config.target}
                color={effect.config.color}
                intensity={effect.config.intensity}
                duration={effect.config.duration}
                onComplete={() => handleEffectComplete(index)}
              />
            );

          case "sky_event":
            return (
              <SkyEventMesh
                key={`sky-${index}-${Date.now()}`}
                type={effect.config.type}
                intensity={effect.config.intensity}
                duration={effect.config.duration}
                color={effect.config.color}
                onComplete={() => handleEffectComplete(index)}
              />
            );

          // Atmosphere shift and other effects are handled by the Realm context
          default:
            return null;
        }
      })}

      {debug && state.activeEffects.length > 0 && (
        <mesh position={[0, 0.1, 0]}>
          <boxGeometry args={[0.5, 0.1, 0.5]} />
          <meshBasicMaterial color="hotpink" />
        </mesh>
      )}
    </group>
  );
}
