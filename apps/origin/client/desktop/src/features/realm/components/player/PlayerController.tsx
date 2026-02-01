/**
 * PlayerController - Controllable avatar for the realm
 *
 * WASD movement with third-person camera following.
 * Inspired by Nexus explorer controls but simplified for realm exploration.
 */

import { useRef, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useKeyboardControls } from "@react-three/drei";
import * as THREE from "three";
import type { Color } from "../../types";

// Movement constants
const MOVE_SPEED = 5;
const SPRINT_MULTIPLIER = 1.8;
const ROTATION_SPEED = 3;
const DAMPING = 0.85;
const FLOAT_AMPLITUDE = 0.1;
const FLOAT_SPEED = 2;

// Controls enum matching KeyboardControls map
export enum Controls {
  forward = "forward",
  backward = "backward",
  left = "left",
  right = "right",
  sprint = "sprint",
}

interface PlayerControllerProps {
  /** Starting position */
  initialPosition?: [number, number, number];
  /** Primary color for the avatar */
  primaryColor?: Color;
  /** Accent color for the avatar */
  accentColor?: Color;
  /** Callback when position changes */
  onPositionChange?: (position: THREE.Vector3) => void;
}

/** Convert HSL color to hex */
function hslToHex(color: Color): string {
  const h = color.h / 360;
  const s = color.s;
  const l = color.l;

  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const r = Math.round(hue2rgb(p, q, h + 1 / 3) * 255);
  const g = Math.round(hue2rgb(p, q, h) * 255);
  const b = Math.round(hue2rgb(p, q, h - 1 / 3) * 255);

  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

export function PlayerController({
  initialPosition = [0, 0.5, 0],
  primaryColor = { h: 45, s: 0.8, l: 0.5 },
  accentColor = { h: 200, s: 0.9, l: 0.6 },
  onPositionChange,
}: PlayerControllerProps) {
  const groupRef = useRef<THREE.Group>(null);
  const velocityRef = useRef(new THREE.Vector3());
  const targetRotationRef = useRef(0);
  const baseYRef = useRef(initialPosition[1]);

  // Avatar mesh refs for animation
  const coreRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.PointLight>(null);

  const { camera } = useThree();

  // Track if we've initialized position
  const initializedRef = useRef(false);

  // Get keyboard state
  const forward = useKeyboardControls<Controls>((state) => state.forward);
  const backward = useKeyboardControls<Controls>((state) => state.backward);
  const left = useKeyboardControls<Controls>((state) => state.left);
  const right = useKeyboardControls<Controls>((state) => state.right);
  const sprint = useKeyboardControls<Controls>((state) => state.sprint);

  // Colors
  const primary = useMemo(() => hslToHex(primaryColor), [primaryColor]);
  const accent = useMemo(() => hslToHex(accentColor), [accentColor]);

  useFrame(({ clock }, delta) => {
    if (!groupRef.current) return;

    const t = clock.elapsedTime;
    const group = groupRef.current;
    const velocity = velocityRef.current;

    // Set initial position only once
    if (!initializedRef.current) {
      group.position.set(...initialPosition);
      initializedRef.current = true;
    }

    // Calculate movement direction based on camera orientation
    const cameraDirection = new THREE.Vector3();
    camera.getWorldDirection(cameraDirection);
    cameraDirection.y = 0;
    cameraDirection.normalize();

    // Right vector perpendicular to camera forward
    const cameraRight = new THREE.Vector3();
    cameraRight.crossVectors(cameraDirection, new THREE.Vector3(0, 1, 0));

    // Input to movement
    const moveDirection = new THREE.Vector3();

    if (forward) moveDirection.add(cameraDirection);
    if (backward) moveDirection.sub(cameraDirection);
    if (left) moveDirection.sub(cameraRight);
    if (right) moveDirection.add(cameraRight);

    // Normalize and apply speed
    if (moveDirection.length() > 0) {
      moveDirection.normalize();
      const speed = sprint ? MOVE_SPEED * SPRINT_MULTIPLIER : MOVE_SPEED;
      velocity.add(moveDirection.multiplyScalar(speed * delta));

      // Rotate avatar to face movement direction
      targetRotationRef.current = Math.atan2(moveDirection.x, moveDirection.z);
    }

    // Apply damping
    velocity.multiplyScalar(DAMPING);

    // Clamp velocity
    if (velocity.length() < 0.001) {
      velocity.set(0, 0, 0);
    }

    // Update position
    group.position.add(velocity);

    // Floating effect
    group.position.y = baseYRef.current + Math.sin(t * FLOAT_SPEED) * FLOAT_AMPLITUDE;

    // Smooth rotation
    const currentRotation = group.rotation.y;
    const targetRotation = targetRotationRef.current;
    const rotationDiff = targetRotation - currentRotation;

    // Handle angle wrapping
    let shortestRotation = rotationDiff;
    if (Math.abs(rotationDiff) > Math.PI) {
      shortestRotation = rotationDiff - Math.sign(rotationDiff) * Math.PI * 2;
    }
    group.rotation.y += shortestRotation * ROTATION_SPEED * delta;

    // Animate avatar parts
    if (coreRef.current) {
      coreRef.current.rotation.y = t * 0.5;
      coreRef.current.rotation.x = Math.sin(t * 0.3) * 0.1;
    }

    if (ringRef.current) {
      ringRef.current.rotation.z = t * 0.8;
    }

    // Boost glow when moving
    if (glowRef.current) {
      const isMoving = velocity.length() > 0.01;
      const targetIntensity = isMoving ? (sprint ? 8 : 4) : 2;
      glowRef.current.intensity += (targetIntensity - glowRef.current.intensity) * 0.1;
    }

    // Notify position change
    onPositionChange?.(group.position.clone());
  });

  return (
    <group ref={groupRef}>
      {/* Core orb */}
      <mesh ref={coreRef}>
        <icosahedronGeometry args={[0.3, 2]} />
        <meshStandardMaterial
          color={primary}
          emissive={primary}
          emissiveIntensity={0.8}
          roughness={0.2}
          metalness={0.8}
        />
      </mesh>

      {/* Inner glow sphere */}
      <mesh scale={0.2}>
        <sphereGeometry args={[1, 16, 16]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.9} />
      </mesh>

      {/* Orbiting ring */}
      <mesh ref={ringRef} rotation={[Math.PI / 4, 0, 0]}>
        <torusGeometry args={[0.5, 0.02, 8, 32]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={0.6}
          transparent
          opacity={0.8}
        />
      </mesh>

      {/* Second ring */}
      <mesh rotation={[-Math.PI / 4, Math.PI / 2, 0]}>
        <torusGeometry args={[0.45, 0.015, 8, 32]} />
        <meshStandardMaterial
          color={primary}
          emissive={primary}
          emissiveIntensity={0.4}
          transparent
          opacity={0.6}
        />
      </mesh>

      {/* Point light for glow effect */}
      <pointLight
        ref={glowRef}
        color={primary}
        intensity={2}
        distance={6}
      />

      {/* Subtle ground shadow indicator */}
      <mesh position={[0, -0.45, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.4, 16]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.2} />
      </mesh>
    </group>
  );
}

export default PlayerController;
