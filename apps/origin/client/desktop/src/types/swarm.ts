/**
 * Swarm Waypoint types for orchestration visualization.
 *
 * These types mirror the Python backend's SwarmSummary dataclasses.
 * Optional fields are conditionally included by Python's to_dict() methods.
 */

/**
 * Latency percentiles for an episode.
 * All fields are always present when the envelope is included.
 */
export interface LatencyEnvelope {
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
}

/**
 * Time breakdown by work category (in milliseconds).
 * All fields are always present when the categories object is included.
 */
export interface WorkCategories {
  llm: number;
  tools: number;
  external: number;
  gates: number;
}

/**
 * A discrete episode in the swarm timeline.
 *
 * Required fields: id, kind, startMs, endMs, concurrency, riskFlags
 *
 * Optional fields (conditionally included by Python backend):
 * - runId: Present for workcell and gates episodes, absent for cycle episodes
 * - cycleNumber: Present for cycle episodes, absent for other episode types
 * - latencyEnvelope: Present when latency metrics are available (computed from workcell durations)
 * - workCategories: Present for completed workcell episodes with duration data
 */
export interface SwarmEpisode {
  id: string;
  kind: "cycle" | "dispatch" | "speculation" | "verification" | "workcell" | "gates";
  startMs: number;
  endMs: number;
  /** Present for workcell/gates episodes; absent for cycle episodes */
  runId?: string;
  /** Present for cycle episodes; absent for workcell/gates episodes */
  cycleNumber?: number;
  concurrency: number;
  /** Present when latency metrics are available */
  latencyEnvelope?: LatencyEnvelope;
  /** Present for completed workcell episodes with duration data */
  workCategories?: WorkCategories;
  riskFlags: string[];
}

/**
 * A group of related runs (e.g., speculate candidates).
 *
 * Optional fields (conditionally included by Python backend):
 * - mergeTarget: Present when the funnel has converged and a winner is selected
 * - endMs: Present when the funnel group has completed
 */
export interface FunnelGroup {
  id: string;
  groupKey: string;
  groupType: "speculation" | "toolchain" | "role" | "speculate" | "retry" | "parallel";
  memberRunIds: string[];
  memberCount: number;
  /** Present when funnel has converged; contains winning run_id */
  mergeTarget?: string;
  exemplarIds: string[];
  startMs: number;
  /** Present when funnel group has completed */
  endMs?: number;
}

/**
 * An outlier detection signal.
 *
 * Optional fields (conditionally included by Python backend):
 * - episodeRef: Present when the beacon is tied to a specific episode
 * - exemplarRef: Present when the beacon is tied to an exemplar trace
 * - value: Present for quantitative anomalies (e.g., slow_p95)
 * - threshold: Present for threshold-based anomalies
 */
export interface OutlierBeacon {
  id: string;
  type: "slow_p95" | "retry" | "timeout" | "policy_stall" | "gate_failure" | "failure";
  severity: "info" | "warning" | "critical" | "error";
  /** Present when tied to a specific episode */
  episodeRef?: string;
  /** Present when tied to an exemplar trace */
  exemplarRef?: string;
  message: string;
  /** Present for quantitative anomalies (observed value) */
  value?: number;
  /** Present for threshold-based anomalies (threshold that was exceeded) */
  threshold?: number;
}

/**
 * Reference to a notable trace for drill-down.
 *
 * Optional fields (conditionally included by Python backend):
 * - artifactPath: Present when an artifact file exists for this exemplar
 */
export interface ExemplarTraceRef {
  id: string;
  runId: string;
  workcellId: string;
  toolchain: string;
  issueId: string;
  /** Label describing why this is an exemplar: "fastest", "slowest", "failed", "winner" */
  label: string;
  /** Present when an artifact file exists for this exemplar */
  artifactPath?: string;
}

export interface RenderJob {
  id: string;
  runId: string;
  status: "pending" | "bundling" | "rendering" | "encoding" | "complete" | "failed";
  progress: number;
  estimatedDurationMs?: number;
  artifactUrl?: string;
  error?: string;
  createdAt: number;
  updatedAt: number;
}

export interface SwarmWaypointState {
  episodes: SwarmEpisode[];
  funnelGroups: FunnelGroup[];
  outlierBeacons: OutlierBeacon[];
  exemplars: ExemplarTraceRef[];
  renderJob?: RenderJob;
  currentTime: number;
  isLive: boolean;
}

export interface SwarmWaypointUIState extends SwarmWaypointState {
  selectedEpisodeId?: string | null;
  selectedExemplarId?: string | null;
  playheadMs: number;
  isPlaying: boolean;
  zoomLevel: number;
  panOffsetMs: number;
}
