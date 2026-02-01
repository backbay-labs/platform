'use client';

/**
 * JobsVisualization - 3D job cluster with real-time updates
 *
 * Simplified inline implementation that doesn't depend on bb-ui bundle
 * to avoid "use client" directive bundling issues.
 */

import { useState, useCallback, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useJobs } from '@/hooks/useJobs';
import { useJobFieldEffects } from '@/hooks/useJobFieldEffects';
import type { Job as ApiJob, JobStatus } from '@/lib/api/jobs';

// -----------------------------------------------------------------------------
// Visual Configuration
// -----------------------------------------------------------------------------

const JOB_VISUALS: Record<JobStatus, {
  color: string;
  opacity: number;
  pulse: boolean;
  size: number;
  emissive?: string;
  emissiveIntensity?: number;
}> = {
  queued: { color: '#00f0ff', opacity: 0.4, pulse: false, size: 0.3 },
  running: { color: '#00f0ff', opacity: 1.0, pulse: true, size: 0.4, emissive: '#00f0ff', emissiveIntensity: 0.3 },
  completed: { color: '#00ff88', opacity: 0.8, pulse: false, size: 0.35 },
  blocked: { color: '#ffaa00', opacity: 0.9, pulse: true, size: 0.35, emissive: '#ffaa00', emissiveIntensity: 0.2 },
  quarantine: { color: '#ff0055', opacity: 1.0, pulse: true, size: 0.35, emissive: '#ff0055', emissiveIntensity: 0.4 },
};

// -----------------------------------------------------------------------------
// Job Node Component
// -----------------------------------------------------------------------------

interface JobNodeProps {
  job: ApiJob;
  position: THREE.Vector3;
  isSelected: boolean;
  isHovered: boolean;
  onClick: () => void;
  onHover: (hovered: boolean) => void;
}

function JobNode({ job, position, isSelected, isHovered, onClick, onHover }: JobNodeProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const visual = JOB_VISUALS[job.status];
  const baseScale = visual.size;
  const pulsePhase = useMemo(() => Math.random() * Math.PI * 2, []);

  useFrame((state) => {
    if (!meshRef.current) return;

    if (visual.pulse) {
      const pulse = Math.sin(state.clock.elapsedTime * 3 + pulsePhase) * 0.1 + 1;
      meshRef.current.scale.setScalar(baseScale * pulse);
    } else {
      const targetScale = isHovered ? baseScale * 1.3 : isSelected ? baseScale * 1.15 : baseScale;
      meshRef.current.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.1);
    }
  });

  const color = new THREE.Color(visual.color);
  const emissiveColor = visual.emissive ? new THREE.Color(visual.emissive) : color;

  return (
    <group position={position}>
      <mesh
        ref={meshRef}
        onClick={(e) => { e.stopPropagation(); onClick(); }}
        onPointerOver={(e) => { e.stopPropagation(); onHover(true); document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { onHover(false); document.body.style.cursor = 'auto'; }}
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

      {isSelected && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[baseScale * 1.4, baseScale * 1.5, 32]} />
          <meshBasicMaterial color={color} transparent opacity={0.6} side={THREE.DoubleSide} />
        </mesh>
      )}

      {isHovered && (
        <Html position={[0, baseScale + 0.3, 0]} center style={{ pointerEvents: 'none' }}>
          <div style={{
            background: 'rgba(0,0,0,0.8)',
            color: 'white',
            fontSize: '12px',
            padding: '4px 8px',
            borderRadius: '4px',
            fontFamily: 'monospace',
            whiteSpace: 'nowrap',
          }}>
            <div style={{ color: '#00f0ff' }}>{job.type.toUpperCase()}</div>
            <div style={{ color: 'rgba(255,255,255,0.6)' }}>{job.name}</div>
            <div style={{ color: 'rgba(255,255,255,0.4)' }}>{job.status}</div>
          </div>
        </Html>
      )}
    </group>
  );
}

// -----------------------------------------------------------------------------
// Inline Job Cluster
// -----------------------------------------------------------------------------

interface InlineJobClusterProps {
  jobs: ApiJob[];
  selectedIds: string[];
  hoveredId: string | null;
  onJobClick: (job: ApiJob) => void;
  onJobHover: (job: ApiJob | null) => void;
  position?: [number, number, number];
}

function InlineJobCluster({ jobs, selectedIds, hoveredId, onJobClick, onJobHover, position = [0, 0, 0] }: InlineJobClusterProps) {
  // Group jobs by status
  const jobsByStatus = useMemo(() => {
    const grouped: Record<JobStatus, ApiJob[]> = {
      queued: [], running: [], completed: [], blocked: [], quarantine: [],
    };
    jobs.forEach((job) => { grouped[job.status]?.push(job); });
    return grouped;
  }, [jobs]);

  // Cluster layout
  const clusterConfig: Record<JobStatus, { angle: number; distance: number; height: number }> = {
    running: { angle: 0, distance: 0, height: 0 },
    queued: { angle: -Math.PI / 4, distance: 2.5, height: 0.5 },
    completed: { angle: Math.PI / 4, distance: 2.5, height: 0.5 },
    blocked: { angle: -3 * Math.PI / 4, distance: 2.5, height: -0.5 },
    quarantine: { angle: 3 * Math.PI / 4, distance: 2.5, height: -0.5 },
  };

  return (
    <group position={position}>
      {(Object.entries(jobsByStatus) as [JobStatus, ApiJob[]][]).map(([status, statusJobs]) => {
        if (statusJobs.length === 0) return null;
        const config = clusterConfig[status];
        const centerPos = new THREE.Vector3(
          Math.cos(config.angle) * config.distance,
          config.height,
          Math.sin(config.angle) * config.distance
        );

        return (
          <group key={status} position={centerPos}>
            {statusJobs.map((job, index) => {
              const angle = (index / Math.max(statusJobs.length, 1)) * Math.PI * 2;
              const radius = statusJobs.length === 1 ? 0 : 0.5;
              const pos = new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);

              return (
                <JobNode
                  key={job.id}
                  job={job}
                  position={pos}
                  isSelected={selectedIds.includes(job.id)}
                  isHovered={hoveredId === job.id}
                  onClick={() => onJobClick(job)}
                  onHover={(hovered) => onJobHover(hovered ? job : null)}
                />
              );
            })}
          </group>
        );
      })}
    </group>
  );
}

// -----------------------------------------------------------------------------
// Props
// -----------------------------------------------------------------------------

export interface JobsVisualizationProps {
  /** Position in 3D space */
  position?: [number, number, number];
  /** Enable field effects on job state changes */
  enableFieldEffects?: boolean;
  /** Callback when a job is selected */
  onJobSelect?: (job: ApiJob | null) => void;
}

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export function JobsVisualization({
  position = [0, 0, 0],
  enableFieldEffects = true,
  onJobSelect,
}: JobsVisualizationProps) {
  const { jobs, isLoading } = useJobs({ realtime: true });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  // Enable field effects for job state transitions
  useJobFieldEffects({ enabled: enableFieldEffects });

  // Handle job click
  const handleJobClick = useCallback((job: ApiJob) => {
    setSelectedIds((prev) => {
      const isSelected = prev.includes(job.id);
      const newSelection = isSelected
        ? prev.filter((id) => id !== job.id)
        : [job.id]; // Single selection

      onJobSelect?.(isSelected ? null : job);
      return newSelection;
    });
  }, [onJobSelect]);

  // Handle job hover
  const handleJobHover = useCallback((job: ApiJob | null) => {
    setHoveredId(job?.id ?? null);
  }, []);

  // Show loading state or empty state
  if (isLoading && jobs.length === 0) {
    return null;
  }

  if (jobs.length === 0) {
    return null;
  }

  return (
    <InlineJobCluster
      jobs={jobs}
      selectedIds={selectedIds}
      hoveredId={hoveredId}
      onJobClick={handleJobClick}
      onJobHover={handleJobHover}
      position={position}
    />
  );
}

export default JobsVisualization;
