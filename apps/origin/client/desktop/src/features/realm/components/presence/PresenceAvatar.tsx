/**
 * PresenceAvatar - lightweight representation of other users in the realm.
 */

import { useMemo, useRef } from "react";
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { RealmPresence, Color } from "../../types";

interface PresenceAvatarProps {
  presence: RealmPresence;
}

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

  return `#${r.toString(16).padStart(2, "0")}${g
    .toString(16)
    .padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

export function PresenceAvatar({ presence }: PresenceAvatarProps) {
  const groupRef = useRef<THREE.Group>(null);
  const color = useMemo(() => {
    const fallback = { h: 200, s: 0.6, l: 0.5 };
    return hslToHex(presence.avatar?.color ?? fallback);
  }, [presence.avatar?.color]);

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = clock.elapsedTime;
    groupRef.current.position.y = presence.position.y + Math.sin(t * 0.8) * 0.05;
    groupRef.current.rotation.y = t * 0.2;
  });

  return (
    <group
      ref={groupRef}
      position={[presence.position.x, presence.position.y, presence.position.z]}
    >
      <mesh>
        <sphereGeometry args={[0.25, 24, 24]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.8}
          roughness={0.25}
          metalness={0.4}
        />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.35, 0.42, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.5} />
      </mesh>
      <Html distanceFactor={10} position={[0, 0.55, 0]}>
        <div className="realm-presence-label">{presence.username}</div>
      </Html>
    </group>
  );
}

export default PresenceAvatar;
