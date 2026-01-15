/**
 * RealmAtmosphere - Environmental effects and ambiance
 *
 * Creates the mood and atmosphere of the realm through:
 * - Dynamic sky dome with time-of-day colors
 * - Ambient particles and effects
 * - Fog and volumetric lighting
 * - Environmental audio cues (visual representation)
 */

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Sky, Stars, Cloud, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import type { AtmosphereConfig, TimeOfDay, Color } from "../../types";

interface RealmAtmosphereProps {
  config: AtmosphereConfig;
  /** Override time of day for preview */
  timeOverride?: TimeOfDay;
}

/** Convert HSL to hex */
function hslToHex(color: Color): string {
  const h = color.h / 360;
  const s = color.s;
  const l = color.l;

  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1/6) return p + (q - p) * 6 * t;
    if (t < 1/2) return q;
    if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
    return p;
  };

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const r = Math.round(hue2rgb(p, q, h + 1/3) * 255);
  const g = Math.round(hue2rgb(p, q, h) * 255);
  const b = Math.round(hue2rgb(p, q, h - 1/3) * 255);

  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/** Time of day settings */
const TIME_SETTINGS: Record<TimeOfDay, {
  sunPosition: [number, number, number];
  ambientIntensity: number;
  sunIntensity: number;
  fogColor: string;
  fogDensity: number;
  starOpacity: number;
}> = {
  dawn: {
    sunPosition: [100, 10, 0],
    ambientIntensity: 0.4,
    sunIntensity: 0.6,
    fogColor: "#ffd4a3",
    fogDensity: 0.015,
    starOpacity: 0.2,
  },
  day: {
    sunPosition: [100, 100, 50],
    ambientIntensity: 0.6,
    sunIntensity: 1,
    fogColor: "#e8f4ff",
    fogDensity: 0.008,
    starOpacity: 0,
  },
  dusk: {
    sunPosition: [-100, 15, 0],
    ambientIntensity: 0.35,
    sunIntensity: 0.5,
    fogColor: "#ff9966",
    fogDensity: 0.02,
    starOpacity: 0.3,
  },
  night: {
    sunPosition: [-100, -50, 0],
    ambientIntensity: 0.15,
    sunIntensity: 0.1,
    fogColor: "#1a1a2e",
    fogDensity: 0.025,
    starOpacity: 1,
  },
  ethereal: {
    sunPosition: [0, 150, 0],
    ambientIntensity: 0.5,
    sunIntensity: 0.3,
    fogColor: "#e0d0ff",
    fogDensity: 0.012,
    starOpacity: 0.6,
  },
};

/** Ambient floating particles */
function AmbientParticles({ color, density = 1 }: { color: string; density?: number }) {
  const particlesRef = useRef<THREE.Points>(null);

  const particleData = useMemo(() => {
    const count = Math.floor(500 * density);
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // Spread particles in a large sphere
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 5 + Math.random() * 25;

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.5 + 5; // Bias upward
      positions[i * 3 + 2] = r * Math.cos(phi);

      sizes[i] = 0.02 + Math.random() * 0.05;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));
    return geometry;
  }, [density]);

  useFrame(({ clock }) => {
    if (particlesRef.current) {
      particlesRef.current.rotation.y = clock.elapsedTime * 0.01;

      // Gentle wave motion
      const positions = particlesRef.current.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < positions.length / 3; i++) {
        const baseY = positions[i * 3 + 1];
        positions[i * 3 + 1] = baseY + Math.sin(clock.elapsedTime * 0.5 + i * 0.1) * 0.01;
      }
      particlesRef.current.geometry.attributes.position.needsUpdate = true;
    }
  });

  return (
    <points ref={particlesRef} geometry={particleData}>
      <pointsMaterial
        color={color}
        size={0.05}
        transparent
        opacity={0.6}
        sizeAttenuation
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

/** Energy streams connecting realm elements */
function EnergyStreams({ color, count = 3 }: { color: string; count?: number }) {
  const streamsRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (streamsRef.current) {
      streamsRef.current.rotation.y = clock.elapsedTime * 0.02;
    }
  });

  const streams = useMemo(() => {
    return Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2;
      const height = 3 + Math.random() * 4;
      return {
        position: [Math.cos(angle) * 8, height, Math.sin(angle) * 8] as [number, number, number],
        rotation: [0, angle, Math.PI / 4 + Math.random() * 0.5] as [number, number, number],
        scale: 0.5 + Math.random() * 0.5,
      };
    });
  }, [count]);

  return (
    <group ref={streamsRef}>
      {streams.map((stream, i) => (
        <mesh key={i} position={stream.position} rotation={stream.rotation}>
          <torusGeometry args={[3 * stream.scale, 0.02, 8, 64, Math.PI]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={0.2}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      ))}
    </group>
  );
}

/** Realm boundary glow */
function RealmBoundary({ color, radius = 30 }: { color: string; radius?: number }) {
  const boundaryRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (boundaryRef.current) {
      const material = boundaryRef.current.material as THREE.ShaderMaterial;
      if (material.uniforms) {
        material.uniforms.time.value = clock.elapsedTime;
      }
    }
  });

  const boundaryMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        color: { value: new THREE.Color(color) },
        time: { value: 0 },
      },
      vertexShader: `
        varying vec3 vPosition;
        void main() {
          vPosition = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 color;
        uniform float time;
        varying vec3 vPosition;

        void main() {
          float dist = length(vPosition.xz);
          float pulse = sin(time * 0.5 + dist * 0.1) * 0.5 + 0.5;
          float alpha = smoothstep(1.0, 0.0, abs(vPosition.y) / 10.0) * 0.1 * pulse;
          gl_FragColor = vec4(color, alpha);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  }, [color]);

  return (
    <mesh ref={boundaryRef} material={boundaryMaterial}>
      <cylinderGeometry args={[radius, radius, 20, 64, 1, true]} />
    </mesh>
  );
}

/** Floating clouds for ethereal atmosphere */
function FloatingClouds({ opacity = 0.3 }: { opacity?: number }) {
  return (
    <group>
      {[...Array(8)].map((_, i) => {
        const angle = (i / 8) * Math.PI * 2;
        const radius = 15 + Math.random() * 10;
        return (
          <Cloud
            key={i}
            position={[
              Math.cos(angle) * radius,
              8 + Math.random() * 5,
              Math.sin(angle) * radius,
            ]}
            opacity={opacity * (0.5 + Math.random() * 0.5)}
            speed={0.1}
            bounds={[5, 2, 2]}
            segments={10}
          />
        );
      })}
    </group>
  );
}

/** Main atmosphere component */
export function RealmAtmosphere({ config, timeOverride }: RealmAtmosphereProps) {
  const timeOfDay = timeOverride || config.timeOfDay;
  const settings = TIME_SETTINGS[timeOfDay];
  const primaryColor = hslToHex(config.primaryColor);

  return (
    <>
      {/* Dynamic sky */}
      <Sky
        distance={450000}
        sunPosition={settings.sunPosition}
        inclination={0.5}
        azimuth={0.25}
        rayleigh={timeOfDay === "ethereal" ? 0.5 : 1}
        turbidity={timeOfDay === "night" ? 20 : 8}
      />

      {/* Stars (visible at night/dusk/ethereal) */}
      {settings.starOpacity > 0 && (
        <Stars
          radius={100}
          depth={50}
          count={5000}
          factor={4}
          saturation={0.5}
          fade
        />
      )}

      {/* Fog */}
      <fog attach="fog" args={[settings.fogColor, 10, 80]} />

      {/* Ambient light */}
      <ambientLight intensity={settings.ambientIntensity} color="#ffffff" />

      {/* Sun/moon light */}
      <directionalLight
        position={settings.sunPosition}
        intensity={settings.sunIntensity}
        color={timeOfDay === "night" ? "#6699ff" : "#ffffff"}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-far={100}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
      />

      {/* Hemisphere light for natural sky/ground color */}
      <hemisphereLight
        args={[
          timeOfDay === "night" ? "#1a1a3e" : "#87ceeb",
          "#3d2817",
          0.3,
        ]}
      />

      {/* Particle systems */}
      {config.particles.map((system, i) => {
        const systemColor = hslToHex(system.color);
        switch (system.type) {
          case "dust":
            return (
              <AmbientParticles
                key={i}
                color={systemColor}
                density={system.density}
              />
            );
          case "sparkle":
            return (
              <Sparkles
                key={i}
                count={Math.floor(system.density * 100)}
                scale={20}
                size={system.size}
                speed={system.speed}
                color={systemColor}
                opacity={0.5}
              />
            );
          case "energy":
            return (
              <EnergyStreams
                key={i}
                color={systemColor}
                count={Math.floor(system.density * 5)}
              />
            );
          default:
            return null;
        }
      })}

      {/* Realm boundary glow */}
      <RealmBoundary color={primaryColor} radius={35} />

      {/* Clouds for ethereal/day atmosphere */}
      {(timeOfDay === "ethereal" || timeOfDay === "day") && (
        <FloatingClouds opacity={timeOfDay === "ethereal" ? 0.4 : 0.2} />
      )}

      {/* Ambient realm glow at center */}
      <pointLight
        position={[0, 2, 0]}
        intensity={0.5}
        color={primaryColor}
        distance={15}
      />
    </>
  );
}

export default RealmAtmosphere;
