/**
 * Compute Routing Feature - MVP #3
 *
 * GPU job submission, backend routing, and billing
 * with multi-backend support (io.net, Akash, Render, AWS)
 */

// Context & Provider
export { ComputeProvider, useCompute } from "./ComputeContext";

// Components
export { ComputeView } from "./components/ComputeView";
export { ComputeDashboard } from "./components/ComputeDashboard";
export { ComputeJobsList } from "./components/ComputeJobsList";
export { ComputeJobCard } from "./components/ComputeJobCard";
export { ComputeJobDetail } from "./components/ComputeJobDetail";
export { ComputeConfigModal } from "./components/ComputeConfigModal";
export { ComputePricingView } from "./components/ComputePricingView";

// Service
export { computeService } from "./computeService";

// Types
export type {
  JobType,
  ComputeBackend,
  ComputeTier,
  JobStatus,
  GPUType,
  ComputeConfig,
  ComputeJob,
  GPUPricing,
  TierInfo,
  PricingMatrix,
  CostEstimate,
  BackendStatus,
  RoutingDecision,
  RunReceipt,
  JobFormData,
  JobFilters,
  ComputeUIState,
  ComputeState,
  ComputeAction,
} from "./types";
