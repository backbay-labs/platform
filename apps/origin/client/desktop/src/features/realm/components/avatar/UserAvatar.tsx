/**
 * UserAvatar - The user's presence in their realm
 *
 * A luminous, animated form that represents the user.
 * Style and complexity evolve based on their creative output.
 */

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Sparkles, MeshDistortMaterial, Trail } from "@react-three/drei";
import * as THREE from "three";
import type { UserAvatar as UserAvatarType, AvatarStyle, Color } from "../../types";

interface UserAvatarProps {
  avatar: UserAvatarType;
  /** Show expanded aura when in create mode */
  isCreating?: boolean;
}

/** Convert HSL color to hex */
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

/** Abstract style - geometric morphing shape */
function AbstractAvatar({ config, isCreating }: { config: UserAvatarType["config"]; isCreating: boolean }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const innerRef = useRef<THREE.Mesh>(null);

  const primaryColor = hslToHex(config.primaryColor);
  const accentColor = hslToHex(config.accentColor);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (meshRef.current) {
      meshRef.current.rotation.y = t * 0.2;
      meshRef.current.rotation.x = Math.sin(t * 0.3) * 0.1;
      meshRef.current.position.y = Math.sin(t * 0.5) * 0.1;
    }
    if (innerRef.current) {
      innerRef.current.rotation.y = -t * 0.4;
      innerRef.current.rotation.z = t * 0.3;
    }
  });

  // Complexity determines geometry detail
  const detail = Math.floor(config.complexity * 3);

  return (
    <group>
      {/* Outer shell */}
      <mesh ref={meshRef}>
        <icosahedronGeometry args={[0.5, detail]} />
        <MeshDistortMaterial
          color={primaryColor}
          emissive={primaryColor}
          emissiveIntensity={isCreating ? 1 : 0.6}
          roughness={0.2}
          metalness={0.8}
          distort={0.3 + config.complexity * 0.2}
          speed={2}
          transparent
          opacity={0.9}
        />
      </mesh>

      {/* Inner core */}
      <mesh ref={innerRef} scale={0.4}>
        <octahedronGeometry args={[1, 0]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#ffffff"
          emissiveIntensity={isCreating ? 3 : 1.5}
          transparent
          opacity={0.7}
        />
      </mesh>

      {/* Central light */}
      <pointLight
        position={[0, 0, 0]}
        intensity={isCreating ? 4 : 2}
        color={primaryColor}
        distance={8}
      />
    </group>
  );
}

/** Elemental style - pure energy form */
function ElementalAvatar({ config, isCreating }: { config: UserAvatarType["config"]; isCreating: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const particlesRef = useRef<THREE.Points>(null);

  const primaryColor = hslToHex(config.primaryColor);

  // Generate swirling particle positions
  const particleData = useMemo(() => {
    const count = 200;
    const positions = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const theta = (i / count) * Math.PI * 8;
      const r = 0.2 + (i / count) * 0.4;
      const y = (i / count - 0.5) * 1.5;

      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(theta) * r;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geometry;
  }, []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (groupRef.current) {
      groupRef.current.rotation.y = t * 0.5;
    }
    if (particlesRef.current) {
      particlesRef.current.rotation.y = t * 0.3;
    }
  });

  return (
    <group ref={groupRef}>
      {/* Energy core */}
      <mesh>
        <sphereGeometry args={[0.2, 32, 32]} />
        <meshBasicMaterial color={primaryColor} transparent opacity={0.8} />
      </mesh>

      {/* Swirling particles */}
      <points ref={particlesRef} geometry={particleData}>
        <pointsMaterial
          color={primaryColor}
          size={0.03}
          transparent
          opacity={0.8}
          sizeAttenuation
        />
      </points>

      {/* Outer glow rings */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} rotation={[Math.PI / 2, 0, (i / 3) * Math.PI]}>
          <torusGeometry args={[0.4 + i * 0.15, 0.02, 8, 32]} />
          <meshBasicMaterial
            color={primaryColor}
            transparent
            opacity={0.3 - i * 0.08}
          />
        </mesh>
      ))}

      {/* Sparkles */}
      <Sparkles
        count={isCreating ? 80 : 40}
        scale={1.5}
        size={isCreating ? 4 : 2}
        speed={0.6}
        color={primaryColor}
        opacity={0.6}
      />

      {/* Central light */}
      <pointLight
        position={[0, 0, 0]}
        intensity={isCreating ? 5 : 2.5}
        color={primaryColor}
        distance={10}
      />
    </group>
  );
}

/** Geometric style - precise angular form */
function GeometricAvatar({ config, isCreating }: { config: UserAvatarType["config"]; isCreating: boolean }) {
  const outerRef = useRef<THREE.Mesh>(null);
  const innerRef = useRef<THREE.Mesh>(null);
  const frameRef = useRef<THREE.Group>(null);

  const primaryColor = hslToHex(config.primaryColor);
  const accentColor = hslToHex(config.accentColor);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (outerRef.current) {
      outerRef.current.rotation.y = t * 0.15;
      outerRef.current.rotation.x = t * 0.1;
    }
    if (innerRef.current) {
      innerRef.current.rotation.y = -t * 0.3;
      innerRef.current.rotation.z = t * 0.2;
    }
    if (frameRef.current) {
      frameRef.current.rotation.y = t * 0.05;
    }
  });

  return (
    <group>
      {/* Outer dodecahedron frame */}
      <group ref={frameRef}>
        <mesh ref={outerRef}>
          <dodecahedronGeometry args={[0.6, 0]} />
          <meshStandardMaterial
            color={primaryColor}
            emissive={primaryColor}
            emissiveIntensity={0.3}
            wireframe
            transparent
            opacity={0.6}
          />
        </mesh>
      </group>

      {/* Inner octahedron */}
      <mesh ref={innerRef}>
        <octahedronGeometry args={[0.35, 0]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={isCreating ? 1 : 0.5}
          roughness={0.1}
          metalness={0.9}
        />
      </mesh>

      {/* Corner accent lights */}
      {[0, 1, 2, 3].map((i) => (
        <pointLight
          key={i}
          position={[
            Math.cos((i / 4) * Math.PI * 2) * 0.5,
            0,
            Math.sin((i / 4) * Math.PI * 2) * 0.5,
          ]}
          intensity={isCreating ? 1 : 0.3}
          color={accentColor}
          distance={2}
        />
      ))}

      {/* Central light */}
      <pointLight
        position={[0, 0, 0]}
        intensity={isCreating ? 3 : 1.5}
        color={primaryColor}
        distance={6}
      />
    </group>
  );
}

/** Organic style - flowing, natural form */
function OrganicAvatar({ config, isCreating }: { config: UserAvatarType["config"]; isCreating: boolean }) {
  const meshRef = useRef<THREE.Mesh>(null);

  const primaryColor = hslToHex(config.primaryColor);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (meshRef.current) {
      meshRef.current.rotation.y = t * 0.1;
      meshRef.current.position.y = Math.sin(t * 0.4) * 0.15;
      const breathe = 1 + Math.sin(t * 0.6) * 0.08;
      meshRef.current.scale.setScalar(breathe);
    }
  });

  return (
    <group>
      {/* Main organic form */}
      <Trail
        width={0.5}
        length={8}
        color={primaryColor}
        attenuation={(t) => t * t}
      >
        <mesh ref={meshRef}>
          <sphereGeometry args={[0.4, 32, 32]} />
          <MeshDistortMaterial
            color={primaryColor}
            emissive={primaryColor}
            emissiveIntensity={isCreating ? 0.8 : 0.4}
            roughness={0.3}
            metalness={0.5}
            distort={0.4}
            speed={1.5}
          />
        </mesh>
      </Trail>

      {/* Tendrils */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <mesh
          key={i}
          position={[
            Math.cos((i / 6) * Math.PI * 2) * 0.35,
            -0.2,
            Math.sin((i / 6) * Math.PI * 2) * 0.35,
          ]}
          rotation={[0.4, (i / 6) * Math.PI * 2, 0]}
        >
          <capsuleGeometry args={[0.03, 0.25, 4, 8]} />
          <meshStandardMaterial
            color={primaryColor}
            emissive={primaryColor}
            emissiveIntensity={0.3}
            transparent
            opacity={0.7}
          />
        </mesh>
      ))}

      {/* Particle aura */}
      <Sparkles
        count={isCreating ? 60 : 30}
        scale={1.2}
        size={isCreating ? 3 : 1.5}
        speed={0.3}
        color={primaryColor}
        opacity={0.5}
      />

      {/* Central light */}
      <pointLight
        position={[0, 0, 0]}
        intensity={isCreating ? 3 : 1.5}
        color={primaryColor}
        distance={6}
      />
    </group>
  );
}

/** Main UserAvatar component */
export function UserAvatar({ avatar, isCreating = false }: UserAvatarProps) {
  const position: [number, number, number] = [
    avatar.position.x,
    avatar.position.y,
    avatar.position.z,
  ];

  const renderAvatar = () => {
    const props = { config: avatar.config, isCreating };

    switch (avatar.config.style) {
      case "abstract":
        return <AbstractAvatar {...props} />;
      case "elemental":
        return <ElementalAvatar {...props} />;
      case "geometric":
        return <GeometricAvatar {...props} />;
      case "organic":
        return <OrganicAvatar {...props} />;
      default:
        return <AbstractAvatar {...props} />;
    }
  };

  return (
    <group position={position}>
      {renderAvatar()}

      {/* Aura particles based on intensity */}
      <Sparkles
        count={Math.floor(avatar.config.auraIntensity * 100)}
        scale={2.5}
        size={2}
        speed={0.4}
        color={hslToHex(avatar.config.primaryColor)}
        opacity={avatar.config.auraIntensity * 0.5}
      />
    </group>
  );
}

export default UserAvatar;
