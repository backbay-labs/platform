/**
 * Compute Routing Types - MVP #3
 *
 * Handles GPU job submission, backend routing, and billing
 */

// ============================================================================
// Core Job Types
// ============================================================================

export type JobType = "inference" | "training" | "render" | "pipeline";
export type ComputeBackend = "ionet" | "akash" | "render" | "aws";
export type ComputeTier = "economy" | "standard" | "priority";
export type JobStatus = "queued" | "routing" | "running" | "completed" | "failed" | "cancelled";

export type GPUType =
  | "nvidia-t4"
  | "nvidia-a10g"
  | "nvidia-a100"
  | "nvidia-h100"
  | "nvidia-l4"
  | "nvidia-l40s";

export interface ComputeConfig {
  gpuType: GPUType;
  gpuCount: number;
  memoryGb: number;
  timeoutHours: number;
  inputManifest: string;
  outputLocation: string;
  environmentVars?: Record<string, string>;
  dockerImage?: string;
  entrypoint?: string;
}

export interface ComputeJob {
  id: string;
  userId: string;
  name: string;
  description?: string;
  jobType: JobType;
  config: ComputeConfig;
  backend: ComputeBackend | null;
  tier: ComputeTier;
  status: JobStatus;

  // Billing
  costWholesaleCents: number;
  costUserCents: number;
  marginCents: number;
  gpuHours: number;

  // Progress
  progress: number; // 0-100
  currentStep?: string;
  logs?: string[];

  // Timestamps
  createdAt: string;
  startedAt?: string;
  completedAt?: string;

  // Results
  outputManifest?: string;
  runReceiptHash?: string;
  errorMessage?: string;

  // Realm integration
  spireId?: string; // Which spire initiated this job
}

// ============================================================================
// Pricing Types
// ============================================================================

export interface GPUPricing {
  gpuType: GPUType;
  displayName: string;
  vramGb: number;
  wholesaleCentsPerHour: number;
  economyCentsPerHour: number;
  standardCentsPerHour: number;
  priorityCentsPerHour: number;
  available: boolean;
}

export interface TierInfo {
  tier: ComputeTier;
  displayName: string;
  description: string;
  slaUptime: string;
  supportResponse: string;
  marginPercent: number;
}

export interface PricingMatrix {
  gpuPricing: GPUPricing[];
  tiers: TierInfo[];
  lastUpdated: string;
}

// ============================================================================
// Cost Estimation
// ============================================================================

export interface CostEstimate {
  gpuType: GPUType;
  gpuCount: number;
  estimatedHours: number;
  tier: ComputeTier;
  wholesaleCents: number;
  userCostCents: number;
  marginCents: number;
  breakdown: {
    gpuCostPerHour: number;
    tierMultiplier: number;
    totalGpuCost: number;
  };
}

// ============================================================================
// Backend Routing
// ============================================================================

export interface BackendStatus {
  backend: ComputeBackend;
  displayName: string;
  available: boolean;
  avgLatencyMs: number;
  queueDepth: number;
  supportedGpus: GPUType[];
  region: string;
}

export interface RoutingDecision {
  selectedBackend: ComputeBackend;
  reason: string;
  alternativeBackends: ComputeBackend[];
  estimatedQueueTime: string;
  estimatedStartTime: string;
}

// ============================================================================
// Run Receipt (Proof of Work)
// ============================================================================

export interface RunReceipt {
  jobId: string;
  receiptHash: string;
  timestamp: string;

  // Job summary
  jobType: JobType;
  backend: ComputeBackend;
  gpuType: GPUType;
  gpuHours: number;

  // Verification
  inputHash: string;
  outputHash: string;
  logHash: string;

  // Attestation (optional onchain)
  attestationId?: string;
  attestationTx?: string;
}

// ============================================================================
// Form & UI Types
// ============================================================================

export interface JobFormData {
  name: string;
  description: string;
  jobType: JobType;
  gpuType: GPUType;
  gpuCount: number;
  memoryGb: number;
  timeoutHours: number;
  tier: ComputeTier;
  inputManifest: string;
  outputLocation: string;
  dockerImage?: string;
  entrypoint?: string;
}

export interface JobFilters {
  status?: JobStatus[];
  jobType?: JobType[];
  backend?: ComputeBackend[];
  tier?: ComputeTier[];
  dateRange?: {
    from: string;
    to: string;
  };
}

export interface ComputeUIState {
  activeView: "dashboard" | "submit" | "jobs" | "pricing";
  selectedJobId: string | null;
  filters: JobFilters;
  configModalOpen: boolean;
  prefilledConfig?: Partial<JobFormData>;
}

// ============================================================================
// Context State
// ============================================================================

export interface ComputeState {
  jobs: ComputeJob[];
  pricing: PricingMatrix | null;
  backends: BackendStatus[];
  loading: {
    jobs: boolean;
    pricing: boolean;
    submitting: boolean;
  };
  error: string | null;
  ui: ComputeUIState;
}

// ============================================================================
// Action Types
// ============================================================================

export type ComputeAction =
  | { type: "SET_LOADING"; payload: { key: keyof ComputeState["loading"]; value: boolean } }
  | { type: "SET_ERROR"; payload: string | null }
  | { type: "SET_JOBS"; payload: ComputeJob[] }
  | { type: "ADD_JOB"; payload: ComputeJob }
  | { type: "UPDATE_JOB"; payload: { jobId: string; updates: Partial<ComputeJob> } }
  | { type: "SET_PRICING"; payload: PricingMatrix }
  | { type: "SET_BACKENDS"; payload: BackendStatus[] }
  | { type: "SET_UI"; payload: Partial<ComputeUIState> }
  | { type: "OPEN_CONFIG_MODAL"; payload?: Partial<JobFormData> }
  | { type: "CLOSE_CONFIG_MODAL" };
