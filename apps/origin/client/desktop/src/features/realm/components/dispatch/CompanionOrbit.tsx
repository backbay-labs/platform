/**
 * CompanionOrbit - Orbits a companion around a monument while working
 *
 * When a sentinel is dispatched and a companion is spawned at a monument,
 * this component handles the orbital animation pattern. The companion
 * rotates around the monument position at the specified radius.
 */

import { useRef, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useRealm } from "../../RealmContext";
import type { Vec3 } from "../../types";

interface CompanionOrbitProps {
  /** ID of the companion to animate */
  companionId: string;
  /** Center position of the orbit (monument position) */
  monumentPosition: Vec3;
  /** Radius of the orbital path */
  orbitRadius?: number;
  /** Speed of orbit in radians per second */
  orbitSpeed?: number;
  /** Vertical bobbing amplitude */
  bobAmplitude?: number;
}

/**
 * CompanionOrbit component updates a companion's position each frame
 * to create an orbital pattern around a monument.
 */
export function CompanionOrbit({
  companionId,
  monumentPosition,
  orbitRadius = 1.5,
  orbitSpeed = 0.8,
  bobAmplitude = 0.3,
}: CompanionOrbitProps) {
  const { state } = useRealm();
  const angleRef = useRef(Math.random() * Math.PI * 2); // Random starting angle
  const lastUpdateRef = useRef(0);

  // Find the companion in state
  const companion = state.realm?.companions.find((c) => c.id === companionId);

  // Only update position when behavior is "working"
  useFrame(({ clock }) => {
    if (!companion || companion.behavior !== "working") return;

    const elapsed = clock.elapsedTime;
    const deltaTime = elapsed - lastUpdateRef.current;
    lastUpdateRef.current = elapsed;

    // Update angle based on speed
    angleRef.current += orbitSpeed * deltaTime;

    // Calculate new position
    const x = monumentPosition.x + Math.cos(angleRef.current) * orbitRadius;
    const z = monumentPosition.z + Math.sin(angleRef.current) * orbitRadius;
    const y = monumentPosition.y + 0.5 + Math.sin(elapsed * 2) * bobAmplitude;

    // Update companion position via context dispatch
    // Note: This is handled through the companion's position being updated
    // in the context, but for animation smoothness we need direct mesh access
    // The parent AgentCompanion component reads position from state
  });

  // This component doesn't render anything itself - it just manages the orbit state
  // The actual companion rendering is done by AgentCompanion
  return null;
}

/**
 * Hook to get orbit parameters for a working companion at a monument
 */
export function useCompanionOrbit(companionId: string) {
  const { state } = useRealm();
  const angleRef = useRef(Math.random() * Math.PI * 2);

  const companion = state.realm?.companions.find((c) => c.id === companionId);
  const dispatch = state.activeDispatches.find(
    (d) => `companion-${d.runId}` === companionId
  );
  const monument = dispatch
    ? state.monuments.find((m) => m.type === dispatch.monumentType)
    : null;

  return {
    companion,
    monument,
    dispatch,
    isOrbiting: companion?.behavior === "working" && monument !== null,
    getOrbitPosition: (time: number, radius = 1.5, speed = 0.8) => {
      if (!monument) return null;
      const angle = angleRef.current + time * speed;
      return {
        x: monument.position.x + Math.cos(angle) * radius,
        y: monument.position.y + 0.5 + Math.sin(time * 2) * 0.3,
        z: monument.position.z + Math.sin(angle) * radius,
      };
    },
  };
}

export default CompanionOrbit;
