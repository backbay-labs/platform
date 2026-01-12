/**
 * Compute Service - Mock backend with routing simulation
 *
 * Handles job submission, backend routing, pricing, and status updates.
 * Uses localStorage for persistence in development.
 */

import type {
  ComputeJob,
  ComputeConfig,
  JobType,
  ComputeTier,
  GPUType,
  ComputeBackend,
  JobStatus,
  PricingMatrix,
  BackendStatus,
  CostEstimate,
  RoutingDecision,
  RunReceipt,
  JobFormData,
  JobFilters,
} from "./types";

// ============================================================================
// Constants
// ============================================================================

const STORAGE_KEY = "cyntra_compute_jobs";

const PRICING_MATRIX: PricingMatrix = {
  gpuPricing: [
    {
      gpuType: "nvidia-t4",
      displayName: "NVIDIA T4",
      vramGb: 16,
      wholesaleCentsPerHour: 35,
      economyCentsPerHour: 39,
      standardCentsPerHour: 42,
      priorityCentsPerHour: 47,
      available: true,
    },
    {
      gpuType: "nvidia-l4",
      displayName: "NVIDIA L4",
      vramGb: 24,
      wholesaleCentsPerHour: 55,
      economyCentsPerHour: 61,
      standardCentsPerHour: 66,
      priorityCentsPerHour: 74,
      available: true,
    },
    {
      gpuType: "nvidia-a10g",
      displayName: "NVIDIA A10G",
      vramGb: 24,
      wholesaleCentsPerHour: 80,
      economyCentsPerHour: 88,
      standardCentsPerHour: 96,
      priorityCentsPerHour: 108,
      available: true,
    },
    {
      gpuType: "nvidia-l40s",
      displayName: "NVIDIA L40S",
      vramGb: 48,
      wholesaleCentsPerHour: 150,
      economyCentsPerHour: 165,
      standardCentsPerHour: 180,
      priorityCentsPerHour: 203,
      available: true,
    },
    {
      gpuType: "nvidia-a100",
      displayName: "NVIDIA A100",
      vramGb: 80,
      wholesaleCentsPerHour: 200,
      economyCentsPerHour: 220,
      standardCentsPerHour: 240,
      priorityCentsPerHour: 270,
      available: true,
    },
    {
      gpuType: "nvidia-h100",
      displayName: "NVIDIA H100",
      vramGb: 80,
      wholesaleCentsPerHour: 350,
      economyCentsPerHour: 385,
      standardCentsPerHour: 420,
      priorityCentsPerHour: 473,
      available: true,
    },
  ],
  tiers: [
    {
      tier: "economy",
      displayName: "Economy",
      description: "Best-effort scheduling, no SLA guarantee",
      slaUptime: "Best effort",
      supportResponse: "Community",
      marginPercent: 10,
    },
    {
      tier: "standard",
      displayName: "Standard",
      description: "99% uptime SLA with 4-hour support",
      slaUptime: "99%",
      supportResponse: "4 hours",
      marginPercent: 20,
    },
    {
      tier: "priority",
      displayName: "Priority",
      description: "99.9% uptime SLA with 1-hour support",
      slaUptime: "99.9%",
      supportResponse: "1 hour",
      marginPercent: 35,
    },
  ],
  lastUpdated: new Date().toISOString(),
};

const BACKENDS: BackendStatus[] = [
  {
    backend: "ionet",
    displayName: "io.net",
    available: true,
    avgLatencyMs: 45,
    queueDepth: 12,
    supportedGpus: ["nvidia-t4", "nvidia-a10g", "nvidia-a100", "nvidia-h100"],
    region: "Global",
  },
  {
    backend: "akash",
    displayName: "Akash Network",
    available: true,
    avgLatencyMs: 120,
    queueDepth: 8,
    supportedGpus: ["nvidia-t4", "nvidia-l4", "nvidia-a10g"],
    region: "Decentralized",
  },
  {
    backend: "render",
    displayName: "Render Network",
    available: true,
    avgLatencyMs: 80,
    queueDepth: 5,
    supportedGpus: ["nvidia-t4", "nvidia-a10g", "nvidia-l40s", "nvidia-a100"],
    region: "Global",
  },
  {
    backend: "aws",
    displayName: "AWS (Fallback)",
    available: true,
    avgLatencyMs: 20,
    queueDepth: 0,
    supportedGpus: ["nvidia-t4", "nvidia-l4", "nvidia-a10g", "nvidia-l40s", "nvidia-a100", "nvidia-h100"],
    region: "us-east-1",
  },
];

// ============================================================================
// Helpers
// ============================================================================

function generateId(): string {
  return `job_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

function generateReceiptHash(): string {
  return `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("")}`;
}

function loadJobs(): ComputeJob[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

function saveJobs(jobs: ComputeJob[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(jobs));
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ============================================================================
// Service Implementation
// ============================================================================

class ComputeService {
  private jobUpdateCallbacks: Map<string, (job: ComputeJob) => void> = new Map();

  // ---------------------------------------------------------------------------
  // Pricing
  // ---------------------------------------------------------------------------

  async getPricing(): Promise<PricingMatrix> {
    await delay(100);
    return PRICING_MATRIX;
  }

  async getBackends(): Promise<BackendStatus[]> {
    await delay(100);
    return BACKENDS;
  }

  async estimateCost(
    gpuType: GPUType,
    gpuCount: number,
    estimatedHours: number,
    tier: ComputeTier
  ): Promise<CostEstimate> {
    await delay(50);

    const gpuPricing = PRICING_MATRIX.gpuPricing.find((p) => p.gpuType === gpuType);
    if (!gpuPricing) {
      throw new Error(`Unknown GPU type: ${gpuType}`);
    }

    const tierKey = `${tier}CentsPerHour` as keyof typeof gpuPricing;
    const gpuCostPerHour = gpuPricing[tierKey] as number;
    const wholesaleCostPerHour = gpuPricing.wholesaleCentsPerHour;

    const tierInfo = PRICING_MATRIX.tiers.find((t) => t.tier === tier)!;
    const tierMultiplier = 1 + tierInfo.marginPercent / 100;

    const totalGpuCost = gpuCostPerHour * gpuCount * estimatedHours;
    const wholesaleCents = wholesaleCostPerHour * gpuCount * estimatedHours;
    const marginCents = totalGpuCost - wholesaleCents;

    return {
      gpuType,
      gpuCount,
      estimatedHours,
      tier,
      wholesaleCents: Math.round(wholesaleCents),
      userCostCents: Math.round(totalGpuCost),
      marginCents: Math.round(marginCents),
      breakdown: {
        gpuCostPerHour,
        tierMultiplier,
        totalGpuCost,
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Routing
  // ---------------------------------------------------------------------------

  async selectBackend(gpuType: GPUType, tier: ComputeTier): Promise<RoutingDecision> {
    await delay(200);

    // Filter backends that support this GPU and are available
    const eligibleBackends = BACKENDS.filter(
      (b) => b.available && b.supportedGpus.includes(gpuType)
    );

    if (eligibleBackends.length === 0) {
      throw new Error(`No backends available for GPU type: ${gpuType}`);
    }

    // Priority tier prefers AWS for reliability
    // Economy tier prefers lowest queue depth
    // Standard balances both
    let sorted: BackendStatus[];

    if (tier === "priority") {
      sorted = eligibleBackends.sort((a, b) => {
        if (a.backend === "aws") return -1;
        if (b.backend === "aws") return 1;
        return a.avgLatencyMs - b.avgLatencyMs;
      });
    } else if (tier === "economy") {
      sorted = eligibleBackends.sort((a, b) => a.queueDepth - b.queueDepth);
    } else {
      // Standard - balance latency and queue
      sorted = eligibleBackends.sort(
        (a, b) => a.avgLatencyMs + a.queueDepth * 10 - (b.avgLatencyMs + b.queueDepth * 10)
      );
    }

    const selected = sorted[0];
    const alternatives = sorted.slice(1).map((b) => b.backend);

    const queueMinutes = selected.queueDepth * 2;
    const now = new Date();
    const startTime = new Date(now.getTime() + queueMinutes * 60 * 1000);

    return {
      selectedBackend: selected.backend,
      reason: tier === "priority"
        ? "Priority tier: selected most reliable backend"
        : tier === "economy"
        ? "Economy tier: selected backend with shortest queue"
        : "Standard tier: balanced latency and queue depth",
      alternativeBackends: alternatives,
      estimatedQueueTime: `${queueMinutes} minutes`,
      estimatedStartTime: startTime.toISOString(),
    };
  }

  // ---------------------------------------------------------------------------
  // Job Management
  // ---------------------------------------------------------------------------

  async submitJob(formData: JobFormData, userId: string, spireId?: string): Promise<ComputeJob> {
    await delay(300);

    // Route to backend
    const routing = await this.selectBackend(formData.gpuType, formData.tier);

    // Estimate cost
    const estimate = await this.estimateCost(
      formData.gpuType,
      formData.gpuCount,
      formData.timeoutHours,
      formData.tier
    );

    const config: ComputeConfig = {
      gpuType: formData.gpuType,
      gpuCount: formData.gpuCount,
      memoryGb: formData.memoryGb,
      timeoutHours: formData.timeoutHours,
      inputManifest: formData.inputManifest,
      outputLocation: formData.outputLocation,
      dockerImage: formData.dockerImage,
      entrypoint: formData.entrypoint,
    };

    const job: ComputeJob = {
      id: generateId(),
      userId,
      name: formData.name,
      description: formData.description,
      jobType: formData.jobType,
      config,
      backend: routing.selectedBackend,
      tier: formData.tier,
      status: "queued",
      costWholesaleCents: estimate.wholesaleCents,
      costUserCents: estimate.userCostCents,
      marginCents: estimate.marginCents,
      gpuHours: formData.gpuCount * formData.timeoutHours,
      progress: 0,
      createdAt: new Date().toISOString(),
      spireId,
    };

    const jobs = loadJobs();
    jobs.unshift(job);
    saveJobs(jobs);

    // Start simulated execution
    this.simulateJobExecution(job.id);

    return job;
  }

  async getJobs(filters?: JobFilters): Promise<ComputeJob[]> {
    await delay(100);

    let jobs = loadJobs();

    if (filters) {
      if (filters.status && filters.status.length > 0) {
        jobs = jobs.filter((j) => filters.status!.includes(j.status));
      }
      if (filters.jobType && filters.jobType.length > 0) {
        jobs = jobs.filter((j) => filters.jobType!.includes(j.jobType));
      }
      if (filters.backend && filters.backend.length > 0) {
        jobs = jobs.filter((j) => j.backend && filters.backend!.includes(j.backend));
      }
      if (filters.tier && filters.tier.length > 0) {
        jobs = jobs.filter((j) => filters.tier!.includes(j.tier));
      }
      if (filters.dateRange) {
        const from = new Date(filters.dateRange.from);
        const to = new Date(filters.dateRange.to);
        jobs = jobs.filter((j) => {
          const created = new Date(j.createdAt);
          return created >= from && created <= to;
        });
      }
    }

    return jobs;
  }

  async getJob(jobId: string): Promise<ComputeJob | null> {
    await delay(50);
    const jobs = loadJobs();
    return jobs.find((j) => j.id === jobId) || null;
  }

  async cancelJob(jobId: string): Promise<ComputeJob> {
    await delay(200);

    const jobs = loadJobs();
    const index = jobs.findIndex((j) => j.id === jobId);

    if (index === -1) {
      throw new Error(`Job not found: ${jobId}`);
    }

    const job = jobs[index];

    if (job.status === "completed" || job.status === "failed" || job.status === "cancelled") {
      throw new Error(`Cannot cancel job in status: ${job.status}`);
    }

    job.status = "cancelled";
    job.completedAt = new Date().toISOString();

    jobs[index] = job;
    saveJobs(jobs);

    return job;
  }

  // ---------------------------------------------------------------------------
  // Run Receipt
  // ---------------------------------------------------------------------------

  async getRunReceipt(jobId: string): Promise<RunReceipt | null> {
    const job = await this.getJob(jobId);

    if (!job || job.status !== "completed" || !job.runReceiptHash) {
      return null;
    }

    return {
      jobId: job.id,
      receiptHash: job.runReceiptHash,
      timestamp: job.completedAt!,
      jobType: job.jobType,
      backend: job.backend!,
      gpuType: job.config.gpuType,
      gpuHours: job.gpuHours,
      inputHash: generateReceiptHash(),
      outputHash: generateReceiptHash(),
      logHash: generateReceiptHash(),
    };
  }

  // ---------------------------------------------------------------------------
  // Job Update Subscription
  // ---------------------------------------------------------------------------

  subscribeToJob(jobId: string, callback: (job: ComputeJob) => void): () => void {
    this.jobUpdateCallbacks.set(jobId, callback);
    return () => {
      this.jobUpdateCallbacks.delete(jobId);
    };
  }

  // ---------------------------------------------------------------------------
  // Simulation (Development Only)
  // ---------------------------------------------------------------------------

  private async simulateJobExecution(jobId: string): Promise<void> {
    const steps: { status: JobStatus; progress: number; step: string; delay: number }[] = [
      { status: "routing", progress: 5, step: "Routing to backend...", delay: 1000 },
      { status: "running", progress: 15, step: "Initializing GPU resources...", delay: 2000 },
      { status: "running", progress: 30, step: "Loading input data...", delay: 1500 },
      { status: "running", progress: 50, step: "Processing...", delay: 3000 },
      { status: "running", progress: 70, step: "Computing results...", delay: 2500 },
      { status: "running", progress: 85, step: "Writing output...", delay: 1500 },
      { status: "running", progress: 95, step: "Generating run receipt...", delay: 1000 },
      { status: "completed", progress: 100, step: "Complete", delay: 500 },
    ];

    for (const step of steps) {
      await delay(step.delay);

      const jobs = loadJobs();
      const index = jobs.findIndex((j) => j.id === jobId);

      if (index === -1) return;

      const job = jobs[index];

      // Check if cancelled
      if (job.status === "cancelled") return;

      // Simulate occasional failure (10% chance)
      if (step.status === "running" && step.progress === 50 && Math.random() < 0.1) {
        job.status = "failed";
        job.errorMessage = "Simulated failure: GPU memory exceeded";
        job.completedAt = new Date().toISOString();
        jobs[index] = job;
        saveJobs(jobs);

        const callback = this.jobUpdateCallbacks.get(jobId);
        if (callback) callback(job);
        return;
      }

      job.status = step.status;
      job.progress = step.progress;
      job.currentStep = step.step;

      if (step.status === "running" && !job.startedAt) {
        job.startedAt = new Date().toISOString();
      }

      if (step.status === "completed") {
        job.completedAt = new Date().toISOString();
        job.runReceiptHash = generateReceiptHash();
        job.outputManifest = `cyntra://outputs/${job.id}/manifest.json`;
      }

      jobs[index] = job;
      saveJobs(jobs);

      const callback = this.jobUpdateCallbacks.get(jobId);
      if (callback) callback(job);
    }
  }

  // ---------------------------------------------------------------------------
  // Dashboard Stats
  // ---------------------------------------------------------------------------

  async getDashboardStats(): Promise<{
    totalJobs: number;
    runningJobs: number;
    completedJobs: number;
    failedJobs: number;
    totalGpuHours: number;
    totalSpendCents: number;
    avgCostPerJob: number;
  }> {
    await delay(100);

    const jobs = loadJobs();

    const totalJobs = jobs.length;
    const runningJobs = jobs.filter((j) => j.status === "running" || j.status === "queued" || j.status === "routing").length;
    const completedJobs = jobs.filter((j) => j.status === "completed").length;
    const failedJobs = jobs.filter((j) => j.status === "failed").length;
    const totalGpuHours = jobs.reduce((sum, j) => sum + j.gpuHours, 0);
    const totalSpendCents = jobs
      .filter((j) => j.status === "completed")
      .reduce((sum, j) => sum + j.costUserCents, 0);
    const avgCostPerJob = completedJobs > 0 ? Math.round(totalSpendCents / completedJobs) : 0;

    return {
      totalJobs,
      runningJobs,
      completedJobs,
      failedJobs,
      totalGpuHours,
      totalSpendCents,
      avgCostPerJob,
    };
  }
}

export const computeService = new ComputeService();
