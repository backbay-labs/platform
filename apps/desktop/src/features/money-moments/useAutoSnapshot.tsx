/**
 * useAutoSnapshot - Automatically capture Realm state on significant Money Moments
 *
 * Creates a visual journal of financial milestones by capturing:
 * - 3D viewport screenshot
 * - Realm state snapshot
 * - Moment context and metadata
 *
 * Snapshots are stored for:
 * - Photo mode viewing
 * - Time-lapse generation
 * - Achievement gallery
 * - Social sharing
 */

import { useRef, useCallback, useEffect, useState } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { MoneyMoment, MoneyMomentType } from "./types";
import { useMoneyMoments } from "./MoneyMomentsContext";

// =============================================================================
// TYPES
// =============================================================================

export interface RealmSnapshot {
  id: string;
  /** Trigger moment */
  momentId: string;
  momentType: MoneyMomentType;
  momentLabel: string;
  /** Capture data */
  imageDataUrl: string; // Base64 PNG
  thumbnailDataUrl: string; // Smaller version
  /** Realm state at capture */
  realmState: {
    islandCount: number;
    companionCount: number;
    structureCount: number;
    atmospherePreset: string;
    constellationStarCount: number;
  };
  /** Camera */
  cameraPosition: { x: number; y: number; z: number };
  cameraTarget: { x: number; y: number; z: number };
  /** Metadata */
  capturedAt: string;
  displayName: string;
  tags: string[];
  /** User annotations */
  userCaption?: string;
  isFavorite: boolean;
  isPublic: boolean;
}

export interface SnapshotState {
  snapshots: RealmSnapshot[];
  captureInProgress: boolean;
  lastCaptureAt: string | null;
  autoCaptureMomentTypes: MoneyMomentType[];
  captureQuality: "low" | "medium" | "high";
}

export interface SnapshotConfig {
  /** Which moment types trigger auto-capture */
  triggerMomentTypes: MoneyMomentType[];
  /** Minimum time between captures (ms) */
  cooldownMs: number;
  /** Capture resolution */
  resolution: { width: number; height: number };
  /** Thumbnail resolution */
  thumbnailResolution: { width: number; height: number };
  /** Maximum snapshots to keep */
  maxSnapshots: number;
  /** Enable capture flash effect */
  flashEnabled: boolean;
}

// =============================================================================
// CONSTANTS
// =============================================================================

export const DEFAULT_SNAPSHOT_CONFIG: SnapshotConfig = {
  triggerMomentTypes: [
    "first_creator_sale",
    "milestone_reached",
    "achievement_unlocked",
    "subscription_upgraded",
    "subscription_tier_changed",
  ],
  cooldownMs: 5000,
  resolution: { width: 1920, height: 1080 },
  thumbnailResolution: { width: 320, height: 180 },
  maxSnapshots: 100,
  flashEnabled: true,
};

const MOMENT_TYPE_LABELS: Record<MoneyMomentType, string> = {
  marketplace_purchase: "Marketplace Purchase",
  first_creator_sale: "First Creator Sale",
  item_installed: "Item Installed",
  work_order_completed: "Work Order Completed",
  dispute_resolved: "Dispute Resolved",
  compute_job_started: "Compute Job Started",
  compute_job_completed: "Compute Job Completed",
  subscription_upgraded: "Subscription Upgraded",
  subscription_tier_changed: "Tier Changed",
  team_invite_accepted: "Team Member Joined",
  companion_purchased: "Companion Acquired",
  verifier_installed: "Verifier Installed",
  achievement_unlocked: "Achievement Unlocked",
  milestone_reached: "Milestone Reached",
};

// =============================================================================
// CAPTURE UTILITIES
// =============================================================================

/**
 * Capture canvas as base64 image
 */
function captureCanvas(
  gl: THREE.WebGLRenderer,
  resolution: { width: number; height: number }
): string {
  // Get current render target
  const currentTarget = gl.getRenderTarget();

  // Create temporary render target at desired resolution
  const renderTarget = new (window as any).THREE.WebGLRenderTarget(
    resolution.width,
    resolution.height,
    {
      minFilter: (window as any).THREE.LinearFilter,
      magFilter: (window as any).THREE.LinearFilter,
      format: (window as any).THREE.RGBAFormat,
    }
  );

  // Note: In production, we'd need to properly re-render the scene to this target
  // For now, we'll capture the existing canvas

  // Create off-screen canvas for resizing
  const canvas = document.createElement("canvas");
  canvas.width = resolution.width;
  canvas.height = resolution.height;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    console.warn("Could not get 2D context for snapshot");
    return "";
  }

  // Draw WebGL canvas to 2D canvas
  ctx.drawImage(gl.domElement, 0, 0, resolution.width, resolution.height);

  // Convert to base64
  const dataUrl = canvas.toDataURL("image/png");

  // Cleanup
  renderTarget.dispose();
  if (currentTarget) {
    gl.setRenderTarget(currentTarget);
  }

  return dataUrl;
}

/**
 * Create thumbnail from full image
 */
function createThumbnail(
  fullImageDataUrl: string,
  thumbnailRes: { width: number; height: number }
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = thumbnailRes.width;
      canvas.height = thumbnailRes.height;
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        resolve("");
        return;
      }

      ctx.drawImage(img, 0, 0, thumbnailRes.width, thumbnailRes.height);
      resolve(canvas.toDataURL("image/jpeg", 0.7));
    };
    img.onerror = () => resolve("");
    img.src = fullImageDataUrl;
  });
}

/**
 * Generate display name for snapshot
 */
function generateSnapshotName(moment: MoneyMoment): string {
  const label = MOMENT_TYPE_LABELS[moment.type];
  const date = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return `${label} - ${date}`;
}

/**
 * Generate tags for snapshot based on moment
 */
function generateTags(moment: MoneyMoment): string[] {
  const tags: string[] = [moment.type];

  // Add amount-based tags
  const amount = getMomentAmount(moment);
  if (amount >= 100000) tags.push("whale");
  else if (amount >= 10000) tags.push("significant");
  else if (amount >= 1000) tags.push("notable");

  // Add type-based tags
  if (["first_creator_sale", "milestone_reached", "achievement_unlocked"].includes(moment.type)) {
    tags.push("milestone");
  }
  if (["subscription_upgraded", "subscription_tier_changed"].includes(moment.type)) {
    tags.push("subscription");
  }
  if (["marketplace_purchase", "item_installed"].includes(moment.type)) {
    tags.push("shopping");
  }

  return tags;
}

function getMomentAmount(moment: MoneyMoment): number {
  switch (moment.type) {
    case "marketplace_purchase":
      return moment.priceCents;
    case "first_creator_sale":
      return moment.revenueCents;
    case "work_order_completed":
      return moment.payoutCents;
    case "compute_job_completed":
      return moment.costCents;
    default:
      return 0;
  }
}

// =============================================================================
// FLASH EFFECT COMPONENT (for external use)
// =============================================================================

export interface CaptureFlashState {
  isFlashing: boolean;
  startedAt: number | null;
}

// =============================================================================
// MAIN HOOK
// =============================================================================

export interface UseAutoSnapshotOptions {
  /** Enable auto-capture */
  enabled?: boolean;
  /** Custom configuration */
  config?: Partial<SnapshotConfig>;
  /** Current realm state (for metadata) */
  realmState?: {
    islandCount: number;
    companionCount: number;
    structureCount: number;
    atmospherePreset: string;
    constellationStarCount: number;
  };
  /** Callback when snapshot is captured */
  onSnapshotCaptured?: (snapshot: RealmSnapshot) => void;
  /** Callback for flash effect */
  onFlash?: () => void;
}

export function useAutoSnapshot(options: UseAutoSnapshotOptions = {}) {
  const {
    enabled = true,
    config: configOverrides,
    realmState: providedRealmState,
    onSnapshotCaptured,
    onFlash,
  } = options;

  // Merge config
  const config: SnapshotConfig = {
    ...DEFAULT_SNAPSHOT_CONFIG,
    ...configOverrides,
  };

  const { state: momentsState } = useMoneyMoments();

  // Try to get Three.js context (may not be available outside Canvas)
  let gl: THREE.WebGLRenderer | null = null;
  let camera: THREE.Camera | null = null;
  try {
    const three = useThree();
    gl = three.gl;
    camera = three.camera;
  } catch {
    // Not in Canvas context - manual capture mode only
  }

  // State
  const [snapshotState, setSnapshotState] = useState<SnapshotState>({
    snapshots: [],
    captureInProgress: false,
    lastCaptureAt: null,
    autoCaptureMomentTypes: config.triggerMomentTypes,
    captureQuality: "high",
  });

  const [flashState, setFlashState] = useState<CaptureFlashState>({
    isFlashing: false,
    startedAt: null,
  });

  // Refs
  const processedMomentsRef = useRef<Set<string>>(new Set());
  const snapshotCounterRef = useRef(0);

  /**
   * Capture snapshot manually or via trigger
   */
  const captureSnapshot = useCallback(
    async (moment: MoneyMoment, manualCapture = false) => {
      if (!enabled && !manualCapture) return null;
      if (snapshotState.captureInProgress) return null;

      // Check cooldown
      if (snapshotState.lastCaptureAt) {
        const elapsed = Date.now() - new Date(snapshotState.lastCaptureAt).getTime();
        if (elapsed < config.cooldownMs && !manualCapture) return null;
      }

      setSnapshotState((prev) => ({ ...prev, captureInProgress: true }));

      // Flash effect
      if (config.flashEnabled) {
        setFlashState({ isFlashing: true, startedAt: Date.now() });
        onFlash?.();
        setTimeout(() => setFlashState({ isFlashing: false, startedAt: null }), 200);
      }

      // Capture image
      let imageDataUrl = "";
      let thumbnailDataUrl = "";

      if (gl) {
        imageDataUrl = captureCanvas(gl, config.resolution);
        thumbnailDataUrl = await createThumbnail(imageDataUrl, config.thumbnailResolution);
      }

      // Get camera state
      const cameraPosition = camera
        ? { x: camera.position.x, y: camera.position.y, z: camera.position.z }
        : { x: 0, y: 5, z: 10 };

      const cameraTarget = { x: 0, y: 0, z: 0 }; // Would come from controls

      // Default realm state if not provided
      const realmState = providedRealmState || {
        islandCount: 3,
        companionCount: 1,
        structureCount: 5,
        atmospherePreset: "default",
        constellationStarCount: 0,
      };

      // Create snapshot
      const snapshot: RealmSnapshot = {
        id: `snapshot-${snapshotCounterRef.current++}`,
        momentId: `moment-${Date.now()}`,
        momentType: moment.type,
        momentLabel: MOMENT_TYPE_LABELS[moment.type],
        imageDataUrl,
        thumbnailDataUrl,
        realmState,
        cameraPosition,
        cameraTarget,
        capturedAt: new Date().toISOString(),
        displayName: generateSnapshotName(moment),
        tags: generateTags(moment),
        isFavorite: false,
        isPublic: false,
      };

      // Update state
      setSnapshotState((prev) => {
        const newSnapshots = [...prev.snapshots, snapshot];
        // Trim to max
        if (newSnapshots.length > config.maxSnapshots) {
          newSnapshots.shift();
        }
        return {
          ...prev,
          snapshots: newSnapshots,
          captureInProgress: false,
          lastCaptureAt: snapshot.capturedAt,
        };
      });

      onSnapshotCaptured?.(snapshot);
      return snapshot;
    },
    [enabled, snapshotState, config, gl, camera, providedRealmState, onSnapshotCaptured, onFlash]
  );

  // Watch for trigger moments
  useEffect(() => {
    if (!enabled) return;
    if (momentsState.pendingMoments.length === 0) return;

    const latestMoment = momentsState.pendingMoments[0];
    const momentKey = `snapshot-${latestMoment.type}-${Date.now()}`;

    if (processedMomentsRef.current.has(momentKey)) return;
    processedMomentsRef.current.add(momentKey);

    // Check if this moment type triggers auto-capture
    if (config.triggerMomentTypes.includes(latestMoment.type)) {
      captureSnapshot(latestMoment, false);
    }

    // Cleanup
    if (processedMomentsRef.current.size > 100) {
      const keys = Array.from(processedMomentsRef.current);
      processedMomentsRef.current = new Set(keys.slice(-50));
    }
  }, [enabled, momentsState.pendingMoments, config.triggerMomentTypes, captureSnapshot]);

  // Actions
  const updateSnapshot = useCallback((id: string, updates: Partial<RealmSnapshot>) => {
    setSnapshotState((prev) => ({
      ...prev,
      snapshots: prev.snapshots.map((s) => (s.id === id ? { ...s, ...updates } : s)),
    }));
  }, []);

  const deleteSnapshot = useCallback((id: string) => {
    setSnapshotState((prev) => ({
      ...prev,
      snapshots: prev.snapshots.filter((s) => s.id !== id),
    }));
  }, []);

  const toggleFavorite = useCallback((id: string) => {
    setSnapshotState((prev) => ({
      ...prev,
      snapshots: prev.snapshots.map((s) =>
        s.id === id ? { ...s, isFavorite: !s.isFavorite } : s
      ),
    }));
  }, []);

  const setCaption = useCallback((id: string, caption: string) => {
    updateSnapshot(id, { userCaption: caption });
  }, [updateSnapshot]);

  const setPublic = useCallback((id: string, isPublic: boolean) => {
    updateSnapshot(id, { isPublic });
  }, [updateSnapshot]);

  return {
    /** Current snapshot state */
    snapshotState,
    /** All snapshots */
    snapshots: snapshotState.snapshots,
    /** Favorite snapshots */
    favorites: snapshotState.snapshots.filter((s) => s.isFavorite),
    /** Flash state for visual effect */
    flashState,
    /** Configuration */
    config,

    /** Manually capture a snapshot */
    captureSnapshot,
    /** Update snapshot metadata */
    updateSnapshot,
    /** Delete a snapshot */
    deleteSnapshot,
    /** Toggle favorite status */
    toggleFavorite,
    /** Set user caption */
    setCaption,
    /** Set public visibility */
    setPublic,

    /** Get snapshots by tag */
    getByTag: (tag: string) => snapshotState.snapshots.filter((s) => s.tags.includes(tag)),
    /** Get snapshots by moment type */
    getByMomentType: (type: MoneyMomentType) =>
      snapshotState.snapshots.filter((s) => s.momentType === type),
    /** Get most recent snapshot */
    getMostRecent: () => snapshotState.snapshots[snapshotState.snapshots.length - 1],
  };
}

// =============================================================================
// FLASH OVERLAY COMPONENT
// =============================================================================

interface CaptureFlashOverlayProps {
  flashState: CaptureFlashState;
}

/**
 * CaptureFlashOverlay - Add to your UI to show capture flash effect
 *
 * Usage:
 * ```tsx
 * const { flashState } = useAutoSnapshot();
 * return <CaptureFlashOverlay flashState={flashState} />;
 * ```
 */
export function CaptureFlashOverlay({ flashState }: CaptureFlashOverlayProps) {
  if (!flashState.isFlashing) return null;

  const elapsed = flashState.startedAt ? Date.now() - flashState.startedAt : 0;
  const opacity = Math.max(0, 1 - elapsed / 200);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "white",
        opacity,
        pointerEvents: "none",
        zIndex: 9999,
        transition: "opacity 0.2s ease-out",
      }}
    />
  );
}

// =============================================================================
// GALLERY COMPONENT HELPERS
// =============================================================================

/**
 * Group snapshots by date for gallery view
 */
export function groupSnapshotsByDate(
  snapshots: RealmSnapshot[]
): Map<string, RealmSnapshot[]> {
  const groups = new Map<string, RealmSnapshot[]>();

  for (const snapshot of snapshots) {
    const date = new Date(snapshot.capturedAt).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });

    const existing = groups.get(date) || [];
    existing.push(snapshot);
    groups.set(date, existing);
  }

  return groups;
}

/**
 * Generate time-lapse data from snapshots
 */
export function generateTimelapse(
  snapshots: RealmSnapshot[]
): { frames: string[]; duration: number } {
  const sorted = [...snapshots].sort(
    (a, b) => new Date(a.capturedAt).getTime() - new Date(b.capturedAt).getTime()
  );

  return {
    frames: sorted.map((s) => s.imageDataUrl).filter(Boolean),
    duration: sorted.length * 500, // 500ms per frame
  };
}
