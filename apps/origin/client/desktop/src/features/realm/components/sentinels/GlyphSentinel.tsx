/**
 * GlyphSentinel - 3D representation when sentinel is in scene
 *
 * Used for the streaking animation from drop point to monument.
 * Animates position from drop point to monument position with
 * energy trail effects.
 */

import { useRef, useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Vec3, MonumentType } from "../../types";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface GlyphSentinelProps {
  /** Starting position (drop point in world coords) */
  from: Vec3;
  /** Target position (monument position) */
  to: Vec3;
  /** Called when the sentinel arrives at the monument */
  onArrive?: () => void;
  /** Hue for the sentinel color (0-360) */
  hue?: number;
  /** Monument type for color mapping */
  monumentType?: MonumentType;
  /** Animation duration in seconds */
  duration?: number;
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const MONUMENT_HUES: Record<MonumentType, number> = {
  claude: 45,
  codex: 145,
  opencode: 210,
  crush: 280,
};

// Easing function for smooth arrival
function easeOutExpo(t: number): number {
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

// Easing for trail fade
function easeInQuad(t: number): number {
  return t * t;
}

// -----------------------------------------------------------------------------
// Trail Point Buffer
// -----------------------------------------------------------------------------

interface TrailPoint {
  position: THREE.Vector3;
  time: number;
}

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

/**
 * 3D sentinel that animates from drop point to monument.
 * Leaves an energy trail as it travels.
 */
export function GlyphSentinel({
  from,
  to,
  onArrive,
  hue = 45,
  monumentType,
  duration = 0.8,
}: GlyphSentinelProps) {
  const groupRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);
  const trailRef = useRef<THREE.Points>(null);

  const startTimeRef = useRef<number | null>(null);
  const arrivedRef = useRef(false);
  const trailPointsRef = useRef<TrailPoint[]>([]);

  // Determine active hue
  const activeHue = monumentType ? MONUMENT_HUES[monumentType] : hue;

  // Convert Vec3 to Three.js Vector3
  const fromVec = useMemo(() => new THREE.Vector3(from.x, from.y, from.z), [from]);
  const toVec = useMemo(() => new THREE.Vector3(to.x, to.y + 1, to.z), [to]); // Aim slightly above monument

  // Create trail geometry
  const maxTrailPoints = 50;
  const trailGeometry = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(maxTrailPoints * 3);
    const alphas = new Float32Array(maxTrailPoints);

    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("alpha", new THREE.BufferAttribute(alphas, 1));

    return geometry;
  }, []);

  // Trail shader material
  const trailMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        color: { value: new THREE.Color(`hsl(${activeHue}, 80%, 70%)`) },
        time: { value: 0 },
      },
      vertexShader: `
        attribute float alpha;
        varying float vAlpha;
        void main() {
          vAlpha = alpha;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = 6.0 * (1.0 - (-mvPosition.z / 20.0));
        }
      `,
      fragmentShader: `
        uniform vec3 color;
        varying float vAlpha;
        void main() {
          float dist = length(gl_PointCoord - vec2(0.5));
          if (dist > 0.5) discard;
          float falloff = 1.0 - (dist * 2.0);
          gl_FragColor = vec4(color, vAlpha * falloff * 0.8);
        }
      `,
    });
  }, [activeHue]);

  // Core material
  const coreMaterial = useMemo(() => {
    return new THREE.MeshBasicMaterial({
      color: new THREE.Color(`hsl(${activeHue}, 85%, 75%)`),
      transparent: true,
      opacity: 1,
    });
  }, [activeHue]);

  // Glow material
  const glowMaterial = useMemo(() => {
    return new THREE.MeshBasicMaterial({
      color: new THREE.Color(`hsl(${activeHue}, 70%, 60%)`),
      transparent: true,
      opacity: 0.4,
      side: THREE.BackSide,
    });
  }, [activeHue]);

  // Animation frame
  useFrame(({ clock }) => {
    if (arrivedRef.current) return;

    // Initialize start time
    if (startTimeRef.current === null) {
      startTimeRef.current = clock.elapsedTime;
    }

    const elapsed = clock.elapsedTime - startTimeRef.current;
    const progress = Math.min(elapsed / duration, 1);
    const easedProgress = easeOutExpo(progress);

    // Calculate current position (arc trajectory)
    const currentPos = new THREE.Vector3().lerpVectors(fromVec, toVec, easedProgress);

    // Add arc height
    const arcHeight = 2.5 * Math.sin(progress * Math.PI);
    currentPos.y += arcHeight;

    // Update group position
    if (groupRef.current) {
      groupRef.current.position.copy(currentPos);

      // Rotation effect
      groupRef.current.rotation.y = clock.elapsedTime * 4;
    }

    // Pulsing core
    if (coreRef.current) {
      const pulse = 1 + Math.sin(clock.elapsedTime * 15) * 0.2;
      coreRef.current.scale.setScalar(pulse);
    }

    // Glow expansion
    if (glowRef.current) {
      const glowPulse = 1.2 + Math.sin(clock.elapsedTime * 10) * 0.3;
      glowRef.current.scale.setScalar(glowPulse);
    }

    // Update trail
    trailPointsRef.current.push({
      position: currentPos.clone(),
      time: clock.elapsedTime,
    });

    // Remove old trail points
    const trailLifetime = 0.4;
    trailPointsRef.current = trailPointsRef.current.filter(
      (p) => clock.elapsedTime - p.time < trailLifetime
    );

    // Update trail geometry
    if (trailRef.current) {
      const positions = trailGeometry.attributes.position.array as Float32Array;
      const alphas = trailGeometry.attributes.alpha.array as Float32Array;

      for (let i = 0; i < maxTrailPoints; i++) {
        if (i < trailPointsRef.current.length) {
          const point = trailPointsRef.current[trailPointsRef.current.length - 1 - i];
          positions[i * 3] = point.position.x;
          positions[i * 3 + 1] = point.position.y;
          positions[i * 3 + 2] = point.position.z;

          const age = clock.elapsedTime - point.time;
          const normalizedAge = age / trailLifetime;
          alphas[i] = 1 - easeInQuad(normalizedAge);
        } else {
          positions[i * 3] = 0;
          positions[i * 3 + 1] = -1000; // Hide unused points
          positions[i * 3 + 2] = 0;
          alphas[i] = 0;
        }
      }

      trailGeometry.attributes.position.needsUpdate = true;
      trailGeometry.attributes.alpha.needsUpdate = true;
    }

    // Check for arrival
    if (progress >= 1 && !arrivedRef.current) {
      arrivedRef.current = true;
      onArrive?.();
    }
  });

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      trailGeometry.dispose();
      trailMaterial.dispose();
      coreMaterial.dispose();
      glowMaterial.dispose();
    };
  }, [trailGeometry, trailMaterial, coreMaterial, glowMaterial]);

  return (
    <>
      {/* Main sentinel group */}
      <group ref={groupRef} position={[from.x, from.y, from.z]}>
        {/* Core orb */}
        <mesh ref={coreRef}>
          <sphereGeometry args={[0.12, 16, 16]} />
          <primitive object={coreMaterial} attach="material" />
        </mesh>

        {/* Outer glow */}
        <mesh ref={glowRef}>
          <sphereGeometry args={[0.25, 16, 16]} />
          <primitive object={glowMaterial} attach="material" />
        </mesh>

        {/* Energy ring */}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.18, 0.02, 8, 24]} />
          <meshBasicMaterial
            color={`hsl(${activeHue + 20}, 90%, 75%)`}
            transparent
            opacity={0.6}
          />
        </mesh>

        {/* Point light for local illumination */}
        <pointLight
          color={`hsl(${activeHue}, 80%, 70%)`}
          intensity={2}
          distance={3}
        />
      </group>

      {/* Trail particles */}
      <points ref={trailRef}>
        <primitive object={trailGeometry} attach="geometry" />
        <primitive object={trailMaterial} attach="material" />
      </points>
    </>
  );
}

// -----------------------------------------------------------------------------
// Returning Sentinel Variant
// -----------------------------------------------------------------------------

export interface ReturningSentinelProps {
  /** Starting position (monument position) */
  from: Vec3;
  /** Target position (hotbar screen position converted to world) */
  to: Vec3;
  /** Called when the sentinel arrives back */
  onArrive?: () => void;
  /** Hue for the sentinel color */
  hue?: number;
  /** Animation duration in seconds */
  duration?: number;
}

/**
 * Sentinel returning from monument to hotbar.
 * Similar animation but in reverse with a different visual style.
 */
export function ReturningSentinel({
  from,
  to,
  onArrive,
  hue = 45,
  duration = 0.6,
}: ReturningSentinelProps) {
  const groupRef = useRef<THREE.Group>(null);
  const startTimeRef = useRef<number | null>(null);
  const arrivedRef = useRef(false);

  const fromVec = useMemo(() => new THREE.Vector3(from.x, from.y + 1, from.z), [from]);
  const toVec = useMemo(() => new THREE.Vector3(to.x, to.y, to.z), [to]);

  useFrame(({ clock }) => {
    if (arrivedRef.current) return;

    if (startTimeRef.current === null) {
      startTimeRef.current = clock.elapsedTime;
    }

    const elapsed = clock.elapsedTime - startTimeRef.current;
    const progress = Math.min(elapsed / duration, 1);
    const easedProgress = easeOutExpo(progress);

    const currentPos = new THREE.Vector3().lerpVectors(fromVec, toVec, easedProgress);

    // Reverse arc
    const arcHeight = 1.5 * Math.sin(progress * Math.PI);
    currentPos.y += arcHeight;

    if (groupRef.current) {
      groupRef.current.position.copy(currentPos);
      groupRef.current.rotation.y = clock.elapsedTime * 6;

      // Shrink as it returns
      const scale = 1 - progress * 0.7;
      groupRef.current.scale.setScalar(scale);
    }

    if (progress >= 1 && !arrivedRef.current) {
      arrivedRef.current = true;
      onArrive?.();
    }
  });

  return (
    <group ref={groupRef} position={[from.x, from.y + 1, from.z]}>
      {/* Simple returning orb */}
      <mesh>
        <sphereGeometry args={[0.1, 12, 12]} />
        <meshBasicMaterial
          color={`hsl(${hue}, 70%, 70%)`}
          transparent
          opacity={0.8}
        />
      </mesh>

      {/* Subtle glow */}
      <mesh>
        <sphereGeometry args={[0.2, 12, 12]} />
        <meshBasicMaterial
          color={`hsl(${hue}, 60%, 60%)`}
          transparent
          opacity={0.3}
          side={THREE.BackSide}
        />
      </mesh>

      <pointLight
        color={`hsl(${hue}, 70%, 65%)`}
        intensity={1}
        distance={2}
      />
    </group>
  );
}

export default GlyphSentinel;
