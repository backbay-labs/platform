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
    const positionsArray = positionAttr.array as Float32Array;

    const flowSpeed = (flowRate / 30) * delta * 2;
    const maxR = shellRadius * 0.85;

    particlesRef.current.forEach((particle, i) => {
      const { position, phase, speed } = particle;

      switch (channels) {
        case "radial": {
          // Particles move outward from center, respawn at center
          const dir = position.clone().normalize();
          if (dir.length() > 0) {
            position.add(dir.multiplyScalar(flowSpeed * speed));
          } else {
            // If at origin, give random direction
            position.set(
              (Math.random() - 0.5) * 0.01,
              (Math.random() - 0.5) * 0.01,
              (Math.random() - 0.5) * 0.01
            );
          }

          if (position.length() > maxR) {
            position.set(0, 0, 0);
          }
          break;
        }

        case "orbital": {
          // Particles orbit around Y axis at varying heights
          const angle = t * speed + phase;
          const orbitR = shellRadius * (0.3 + 0.4 * ((i % 3) / 3));
          const height = Math.sin(angle * 0.5 + phase) * shellRadius * 0.3;

          position.x = Math.cos(angle) * orbitR;
          position.y = height;
          position.z = Math.sin(angle) * orbitR;
          break;
        }

        case "chaotic": {
          // Random walk with containment inside shell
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

      positionsArray[i * 3] = position.x;
      positionsArray[i * 3 + 1] = position.y;
      positionsArray[i * 3 + 2] = position.z;
    });

    positionAttr.needsUpdate = true;
  });

  if (particleCount === 0) return null;

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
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
