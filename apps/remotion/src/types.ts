/**
 * Run Film input props and re-exported swarm types
 */

export interface LatencyEnvelope {
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
}

export interface WorkCategories {
  llm: number;
  tools: number;
  external: number;
  gates: number;
}

export interface SwarmEpisode {
  id: string;
  kind: "cycle" | "dispatch" | "speculation" | "verification";
  startMs: number;
  endMs?: number | null;
  runId?: string | null;
  cycleNumber?: number | null;
  concurrency: number;
  latencyEnvelope: LatencyEnvelope;
  workCategories: WorkCategories;
  riskFlags: string[];
}

export interface FunnelGroup {
  id: string;
  groupKey: string;
  groupType: "speculation" | "toolchain" | "role";
  memberRunIds: string[];
  memberCount: number;
  mergeTarget?: string | null;
  exemplarIds: string[];
  startMs: number;
  endMs?: number | null;
}

export interface OutlierBeacon {
  id: string;
  type: "slow_p95" | "retry" | "timeout" | "policy_stall" | "gate_failure";
  severity: "info" | "warning" | "critical";
  episodeRef: string;
  exemplarRef?: string | null;
  message: string;
  value?: number | null;
  threshold?: number | null;
}

export interface ExemplarTraceRef {
  id: string;
  runId: string;
  workcellId: string;
  toolchain: string;
  issueId: string;
  label: string;
  artifactPath: string;
}

export interface SwarmWaypointState {
  episodes: SwarmEpisode[];
  funnelGroups: FunnelGroup[];
  outlierBeacons: OutlierBeacon[];
  exemplars: ExemplarTraceRef[];
  currentTime: number;
  isLive: boolean;
}

export interface RunMeta {
  runId: string;
  projectName: string;
  startTime: string;
  endTime: string;
  totalEpisodes: number;
  successCount: number;
  failureCount: number;
}

export interface RenderSettings {
  showIntro: boolean;
  showOutro: boolean;
  highlightOutliers: boolean;
  speedMultiplier: number; // 1 = realtime, 10 = 10x faster
}

export interface RunFilmProps {
  /** Swarm state data */
  swarmState: SwarmWaypointState;
  /** Run metadata */
  runMeta: RunMeta;
  /** Video settings */
  settings: RenderSettings;
}

export * from "./cinema-types";
