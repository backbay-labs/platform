/**
 * EmergenceEffect - Growth ceremony animation
 *
 * When a new structure is created, this creates the visual spectacle:
 * 1. Ground rumbles, particles gather
 * 2. Light beam from above
 * 3. Structure emerges/materializes
 * 4. Final flourish with particle burst
 */

import { useRef, useState, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import * as THREE from "three";

interface EmergenceEffectProps {
  position: [number, number, number];
  color: string;
  duration?: number;
  onComplete?: () => void;
}

export function EmergenceEffect({
  position,
  color,
  duration = 3,
  onComplete,
}: EmergenceEffectProps) {
  const [phase, setPhase] = useState<"gather" | "beam" | "emerge" | "flourish" | "done">("gather");
  const [progress, setProgress] = useState(0);
  const beamRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const startTime = useRef(Date.now());

  useFrame(() => {
    const elapsed = (Date.now() - startTime.current) / 1000;
    const normalizedProgress = Math.min(elapsed / duration, 1);
    setProgress(normalizedProgress);

    // Phase transitions
    if (normalizedProgress < 0.2) {
      setPhase("gather");
    } else if (normalizedProgress < 0.4) {
      setPhase("beam");
    } else if (normalizedProgress < 0.8) {
      setPhase("emerge");
    } else if (normalizedProgress < 1) {
      setPhase("flourish");
    } else {
      setPhase("done");
      onComplete?.();
    }

    // Beam animation
    if (beamRef.current && phase === "beam") {
      const beamProgress = (normalizedProgress - 0.2) / 0.2;
      beamRef.current.scale.y = beamProgress * 10;
      (beamRef.current.material as THREE.MeshBasicMaterial).opacity = 0.3 + beamProgress * 0.4;
    }

    // Ring expansion
    if (ringRef.current) {
      const ringProgress = Math.min(normalizedProgress * 2, 1);
      ringRef.current.scale.setScalar(ringProgress * 3);
      (ringRef.current.material as THREE.MeshBasicMaterial).opacity = (1 - ringProgress) * 0.5;
    }
  });

  if (phase === "done") return null;

  return (
    <group position={position}>
      {/* Ground disturbance ring */}
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[0.5, 0.7, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.5} side={THREE.DoubleSide} />
      </mesh>

      {/* Gathering particles */}
      {(phase === "gather" || phase === "beam") && (
        <Sparkles
          count={50}
          scale={[3, 3, 3]}
          size={3}
          speed={2}
          color={color}
          opacity={0.8}
        />
      )}

      {/* Light beam from above */}
      {(phase === "beam" || phase === "emerge") && (
        <mesh ref={beamRef} position={[0, 5, 0]}>
          <cylinderGeometry args={[0.5, 0.1, 10, 16]} />
          <meshBasicMaterial color={color} transparent opacity={0.3} />
        </mesh>
      )}

      {/* Emergence glow */}
      {phase === "emerge" && (
        <>
          <pointLight
            position={[0, 0.5, 0]}
            intensity={5 * ((progress - 0.4) / 0.4)}
            color={color}
            distance={5}
          />
          <mesh position={[0, 0.5, 0]}>
            <sphereGeometry args={[0.8, 16, 16]} />
            <meshBasicMaterial
              color={color}
              transparent
              opacity={0.2 * ((progress - 0.4) / 0.4)}
            />
          </mesh>
        </>
      )}

      {/* Flourish burst */}
      {phase === "flourish" && (
        <>
          <Sparkles
            count={100}
            scale={[5, 5, 5]}
            size={5}
            speed={4}
            color={color}
            opacity={1 - ((progress - 0.8) / 0.2)}
          />
          {/* Expanding rings */}
          {[0, 1, 2].map((i) => (
            <mesh
              key={i}
              rotation={[-Math.PI / 2, 0, 0]}
              position={[0, 0.1 + i * 0.5, 0]}
              scale={1 + ((progress - 0.8) / 0.2) * (3 + i)}
            >
              <ringGeometry args={[0.3, 0.35, 32]} />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={(1 - ((progress - 0.8) / 0.2)) * 0.3}
                side={THREE.DoubleSide}
              />
            </mesh>
          ))}
        </>
      )}
    </group>
  );
}

export default EmergenceEffect;
