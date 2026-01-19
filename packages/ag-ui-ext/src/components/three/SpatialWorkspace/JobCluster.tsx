"use client";

/**
 * JobCluster - 3D visualization of jobs grouped by status
 *
 * Jobs are displayed as spheres in orbital clusters around a central point,
 * with running jobs at the center and other statuses orbiting around them.
 */

import * as React from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import type { Job, JobStatus } from "@backbay/contract";
import { JOB_VISUALS } from "./types";
import type { JobClusterProps } from "./types";

// -----------------------------------------------------------------------------
// Single Job Node
// -----------------------------------------------------------------------------

interface JobNodeProps {
  job: Job;
  position: THREE.Vector3;
  isSelected: boolean;
  isHovered: boolean;
  onClick: () => void;
  onHover: (hovered: boolean) => void;
}

function JobNode({ job, position, isSelected, isHovered, onClick, onHover }: JobNodeProps) {
  const meshRef = React.useRef<THREE.Mesh>(null);
  const visual = JOB_VISUALS[job.status];
  const baseScale = visual.size || 0.3;

  // Animation state - random phase offset for pulse
  const pulsePhase = React.useMemo(() => Math.random() * Math.PI * 2, []);

  useFrame((state) => {
    if (!meshRef.current) return;

    // Pulse animation for pulsing statuses
    if (visual.pulse) {
      const pulse = Math.sin(state.clock.elapsedTime * 3 + pulsePhase) * 0.1 + 1;
      meshRef.current.scale.setScalar(baseScale * pulse);
    }

    // Hover/selection scale
    const targetScale = isHovered ? baseScale * 1.3 : isSelected ? baseScale * 1.15 : baseScale;
    if (!visual.pulse) {
      meshRef.current.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.1);
    }
  });

  const color = new THREE.Color(visual.color);
  const emissiveColor = visual.emissive ? new THREE.Color(visual.emissive) : color;

  return (
    <group position={position}>
      <mesh
        ref={meshRef}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          onHover(false);
          document.body.style.cursor = "auto";
        }}
      >
        <sphereGeometry args={[1, 32, 32]} />
        <meshStandardMaterial
          color={color}
          transparent
          opacity={visual.opacity}
          emissive={emissiveColor}
          emissiveIntensity={isSelected ? 0.5 : isHovered ? 0.3 : visual.emissiveIntensity || 0}
          metalness={0.3}
          roughness={0.7}
        />
      </mesh>

      {/* Selection ring */}
      {isSelected && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[baseScale * 1.4, baseScale * 1.5, 32]} />
          <meshBasicMaterial color={color} transparent opacity={0.6} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Hover label */}
      {isHovered && (
        <Html
          position={[0, baseScale + 0.3, 0]}
          center
          style={{ pointerEvents: "none" }}
        >
          <div className="bg-black/80 text-white text-xs px-2 py-1 rounded font-mono whitespace-nowrap">
            <div className="text-cyan-400">{job.type.toUpperCase()}</div>
            <div className="text-white/60">{job.id.slice(0, 8)}</div>
            <div className="text-white/40">{job.status}</div>
          </div>
        </Html>
      )}
    </group>
  );
}

// -----------------------------------------------------------------------------
// Status Cluster
// -----------------------------------------------------------------------------

interface StatusClusterProps {
  jobs: Job[];
  status: JobStatus;
  centerPosition: THREE.Vector3;
  orbitRadius: number;
  selectedIds: string[];
  hoveredId: string | null;
  onJobClick: (job: Job) => void;
  onJobHover: (job: Job | null) => void;
}

function StatusCluster({
  jobs,
  status,
  centerPosition,
  orbitRadius,
  selectedIds,
  hoveredId,
  onJobClick,
  onJobHover,
}: StatusClusterProps) {
  const groupRef = React.useRef<THREE.Group>(null);

  // Slowly rotate non-running clusters
  useFrame((state) => {
    if (groupRef.current && status !== "running") {
      groupRef.current.rotation.y = state.clock.elapsedTime * 0.1;
    }
  });

  // Calculate positions in a circular arrangement
  const positions = React.useMemo(() => {
    return jobs.map((_, index) => {
      const angle = (index / Math.max(jobs.length, 1)) * Math.PI * 2;
      const radius = jobs.length === 1 ? 0 : orbitRadius * 0.3;
      return new THREE.Vector3(
        Math.cos(angle) * radius,
        0,
        Math.sin(angle) * radius
      );
    });
  }, [jobs.length, orbitRadius]);

  return (
    <group ref={groupRef} position={centerPosition}>
      {jobs.map((job, index) => (
        <JobNode
          key={job.id}
          job={job}
          position={positions[index]}
          isSelected={selectedIds.includes(job.id)}
          isHovered={hoveredId === job.id}
          onClick={() => onJobClick(job)}
          onHover={(hovered) => onJobHover(hovered ? job : null)}
        />
      ))}
    </group>
  );
}

// -----------------------------------------------------------------------------
// Job Cluster Container
// -----------------------------------------------------------------------------

export function JobCluster({
  jobs,
  selectedIds = [],
  hoveredId = null,
  onJobClick,
  onJobHover,
  position = [0, 0, 0],
}: JobClusterProps) {
  // Group jobs by status
  const jobsByStatus = React.useMemo(() => {
    const grouped: Record<JobStatus, Job[]> = {
      queued: [],
      running: [],
      completed: [],
      blocked: [],
      quarantine: [],
    };

    jobs.forEach((job) => {
      if (grouped[job.status]) {
        grouped[job.status].push(job);
      }
    });

    return grouped;
  }, [jobs]);

  // Cluster layout configuration
  const clusterConfig: Record<JobStatus, { angle: number; distance: number; height: number }> = {
    running: { angle: 0, distance: 0, height: 0 }, // Center
    queued: { angle: -Math.PI / 4, distance: 2.5, height: 0.5 },
    completed: { angle: Math.PI / 4, distance: 2.5, height: 0.5 },
    blocked: { angle: -3 * Math.PI / 4, distance: 2.5, height: -0.5 },
    quarantine: { angle: 3 * Math.PI / 4, distance: 2.5, height: -0.5 },
  };

  return (
    <group position={position}>
      {(Object.entries(jobsByStatus) as [JobStatus, Job[]][]).map(([status, statusJobs]) => {
        if (statusJobs.length === 0) return null;

        const config = clusterConfig[status];
        const centerPos = new THREE.Vector3(
          Math.cos(config.angle) * config.distance,
          config.height,
          Math.sin(config.angle) * config.distance
        );

        return (
          <StatusCluster
            key={status}
            jobs={statusJobs}
            status={status}
            centerPosition={centerPos}
            orbitRadius={1.5}
            selectedIds={selectedIds}
            hoveredId={hoveredId}
            onJobClick={onJobClick || (() => {})}
            onJobHover={onJobHover || (() => {})}
          />
        );
      })}

      {/* Connection lines between running and other clusters */}
      {jobsByStatus.running.length > 0 && (
        <group>
          {(["queued", "completed", "blocked", "quarantine"] as JobStatus[]).map((status) => {
            if (jobsByStatus[status].length === 0) return null;
            const config = clusterConfig[status];
            const endPos = new THREE.Vector3(
              Math.cos(config.angle) * config.distance * 0.8,
              config.height * 0.8,
              Math.sin(config.angle) * config.distance * 0.8
            );

            const points = [new THREE.Vector3(0, 0, 0), endPos];
            const lineGeometry = new THREE.BufferGeometry().setFromPoints(points);

            return (
              <line key={`line-${status}`}>
                <primitive object={lineGeometry} attach="geometry" />
                <lineBasicMaterial
                  color={JOB_VISUALS[status].color}
                  transparent
                  opacity={0.2}
                />
              </line>
            );
          })}
        </group>
      )}
    </group>
  );
}
