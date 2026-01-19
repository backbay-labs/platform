'use client';

/**
 * useJobFieldEffects - Emit field visual effects based on job state changes.
 *
 * Subscribes to job events and translates status transitions into
 * bursts, latches, and anchors on the QuantumField background.
 *
 * Visual Language:
 * - queued → soft burst (low amplitude)
 * - running → create anchor (persistent glow)
 * - completed → burst + remove anchor (celebration)
 * - blocked → amber burst + anchor (warning)
 * - quarantine → rose burst + anchor (alert)
 */

import { useEffect, useRef, useCallback } from 'react';
import { useFieldEmitters } from '@/providers/FieldBusProvider';
import { jobsApi, type JobStreamEvent, type JobStatus } from '@/lib/api/jobs';

// Map job status to field effect parameters
const STATUS_EFFECTS: Record<JobStatus, {
  burstAmplitude: number;
  burstRadius: number;
  anchor: boolean;
  anchorStrength?: number;
}> = {
  queued: {
    burstAmplitude: 0.3,
    burstRadius: 0.08,
    anchor: false,
  },
  running: {
    burstAmplitude: 0.5,
    burstRadius: 0.1,
    anchor: true,
    anchorStrength: 0.8,
  },
  completed: {
    burstAmplitude: 0.9,
    burstRadius: 0.15,
    anchor: false, // Remove anchor on completion
  },
  blocked: {
    burstAmplitude: 0.6,
    burstRadius: 0.12,
    anchor: true,
    anchorStrength: 0.6,
  },
  quarantine: {
    burstAmplitude: 0.7,
    burstRadius: 0.14,
    anchor: true,
    anchorStrength: 0.7,
  },
};

// Generate semi-random but deterministic position from job ID
function jobIdToPosition(jobId: string): { x: number; y: number } {
  let hash = 0;
  for (let i = 0; i < jobId.length; i++) {
    const char = jobId.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }

  // Convert to 0-1 range with padding from edges
  const padding = 0.15;
  const range = 1 - (padding * 2);
  const x = padding + (Math.abs(hash % 1000) / 1000) * range;
  const y = padding + (Math.abs((hash >> 10) % 1000) / 1000) * range;

  // Convert to screen coordinates (center of viewport)
  return {
    x: x * window.innerWidth,
    y: y * window.innerHeight,
  };
}

export interface UseJobFieldEffectsOptions {
  /** Enable the hook */
  enabled?: boolean;
}

export function useJobFieldEffects(options: UseJobFieldEffectsOptions = {}): void {
  const { enabled = true } = options;
  const { emitBurst, emitLatch } = useFieldEmitters();

  // Track active anchors for cleanup
  const activeAnchorsRef = useRef<Set<string>>(new Set());

  // Handle job events and emit field effects
  const handleEvent = useCallback((event: JobStreamEvent) => {
    if (event.type === 'connected') {
      // On connect, create anchors for currently running/blocked/quarantine jobs
      event.jobs.forEach((job) => {
        if (job.status === 'running' || job.status === 'blocked' || job.status === 'quarantine') {
          const pos = jobIdToPosition(job.id);
          emitLatch(`job-${job.id}`, pos.x, pos.y, 'add');
          activeAnchorsRef.current.add(job.id);
        }
      });
      return;
    }

    if (event.type === 'job:deleted') {
      // Remove anchor if it exists
      if (activeAnchorsRef.current.has(event.job.id)) {
        const pos = jobIdToPosition(event.job.id);
        emitLatch(`job-${event.job.id}`, pos.x, pos.y, 'remove');
        activeAnchorsRef.current.delete(event.job.id);
      }
      return;
    }

    // Handle created and updated events
    const { job, previousStatus } = event;
    const effect = STATUS_EFFECTS[job.status];
    const pos = jobIdToPosition(job.id);

    // Emit burst for status change
    if (event.type === 'job:created' || (event.type === 'job:updated' && previousStatus)) {
      emitBurst(pos.x, pos.y, effect.burstAmplitude, effect.burstRadius);
    }

    // Handle anchor transitions
    const hadAnchor = activeAnchorsRef.current.has(job.id);

    if (effect.anchor && !hadAnchor) {
      // Create new anchor
      emitLatch(`job-${job.id}`, pos.x, pos.y, 'add');
      activeAnchorsRef.current.add(job.id);
    } else if (!effect.anchor && hadAnchor) {
      // Remove anchor (e.g., completed)
      emitLatch(`job-${job.id}`, pos.x, pos.y, 'remove');
      activeAnchorsRef.current.delete(job.id);
    }
  }, [emitBurst, emitLatch]);

  // Subscribe to job events
  useEffect(() => {
    if (!enabled) return;

    const unsubscribe = jobsApi.subscribeToJobEvents(handleEvent);

    return () => {
      unsubscribe();
      // Clean up all anchors on unmount
      activeAnchorsRef.current.forEach((jobId) => {
        const pos = jobIdToPosition(jobId);
        emitLatch(`job-${jobId}`, pos.x, pos.y, 'remove');
      });
      activeAnchorsRef.current.clear();
    };
  }, [enabled, handleEvent, emitLatch]);
}
