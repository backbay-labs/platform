/**
 * ComputeDashboard - Overview of compute usage and quick actions
 */

import { useState, useEffect } from "react";
import { useCompute } from "../ComputeContext";
import { computeService } from "../computeService";
import { ComputeJobCard } from "./ComputeJobCard";

interface DashboardStats {
  totalJobs: number;
  runningJobs: number;
  completedJobs: number;
  failedJobs: number;
  totalGpuHours: number;
  totalSpendCents: number;
  avgCostPerJob: number;
}

export function ComputeDashboard() {
  const { state, openConfigModal, setActiveView, formatPrice, selectJob } = useCompute();
  const { jobs, pricing, backends } = state;

  const [stats, setStats] = useState<DashboardStats | null>(null);

  useEffect(() => {
    computeService.getDashboardStats().then(setStats);
  }, [jobs]);

  // Get active/recent jobs for quick view
  const activeJobs = jobs.filter(
    (j) => j.status === "queued" || j.status === "routing" || j.status === "running"
  );
  const recentJobs = jobs
    .filter((j) => j.status === "completed" || j.status === "failed")
    .slice(0, 3);

  return (
    <div className="compute-dashboard">
      {/* Stats Overview */}
      <section className="dashboard-stats">
        <div className="stat-card primary">
          <div className="stat-icon">&gt;</div>
          <div className="stat-content">
            <span className="stat-value">{stats?.runningJobs || 0}</span>
            <span className="stat-label">Active Jobs</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">*</div>
          <div className="stat-content">
            <span className="stat-value">{stats?.completedJobs || 0}</span>
            <span className="stat-label">Completed</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">#</div>
          <div className="stat-content">
            <span className="stat-value">{stats?.totalGpuHours.toFixed(1) || 0}</span>
            <span className="stat-label">GPU Hours</span>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon">$</div>
          <div className="stat-content">
            <span className="stat-value">
              {stats ? formatPrice(stats.totalSpendCents) : "$0.00"}
            </span>
            <span className="stat-label">Total Spend</span>
          </div>
        </div>
      </section>

      {/* Quick Actions */}
      <section className="dashboard-actions">
        <h3>Quick Actions</h3>
        <div className="action-grid">
          <button
            className="action-card inference"
            onClick={() => openConfigModal({ jobType: "inference" })}
          >
            <span className="action-icon">~</span>
            <span className="action-label">Run Inference</span>
            <span className="action-hint">Model predictions</span>
          </button>
          <button
            className="action-card training"
            onClick={() => openConfigModal({ jobType: "training" })}
          >
            <span className="action-icon">^</span>
            <span className="action-label">Training Job</span>
            <span className="action-hint">Fine-tune models</span>
          </button>
          <button
            className="action-card render"
            onClick={() => openConfigModal({ jobType: "render" })}
          >
            <span className="action-icon">@</span>
            <span className="action-label">3D Render</span>
            <span className="action-hint">Blender, fab pipeline</span>
          </button>
          <button
            className="action-card pipeline"
            onClick={() => openConfigModal({ jobType: "pipeline" })}
          >
            <span className="action-icon">=</span>
            <span className="action-label">Pipeline</span>
            <span className="action-hint">Multi-step workflow</span>
          </button>
        </div>
      </section>

      {/* Active Jobs */}
      {activeJobs.length > 0 && (
        <section className="dashboard-section active-jobs">
          <div className="section-header">
            <h3>Active Jobs</h3>
            <button className="btn-link" onClick={() => setActiveView("jobs")}>
              View All
            </button>
          </div>
          <div className="jobs-mini-list">
            {activeJobs.map((job) => (
              <ComputeJobCard
                key={job.id}
                job={job}
                compact
                onSelect={() => selectJob(job.id)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Backend Status */}
      <section className="dashboard-section backends">
        <h3>Backend Status</h3>
        <div className="backends-grid">
          {backends.map((backend) => (
            <div
              key={backend.backend}
              className={`backend-card ${backend.available ? "available" : "unavailable"}`}
            >
              <div className="backend-header">
                <span className="backend-name">{backend.displayName}</span>
                <span className={`status-dot ${backend.available ? "online" : "offline"}`} />
              </div>
              <div className="backend-stats">
                <span className="backend-stat">
                  <span className="label">Latency</span>
                  <span className="value">{backend.avgLatencyMs}ms</span>
                </span>
                <span className="backend-stat">
                  <span className="label">Queue</span>
                  <span className="value">{backend.queueDepth}</span>
                </span>
                <span className="backend-stat">
                  <span className="label">Region</span>
                  <span className="value">{backend.region}</span>
                </span>
              </div>
              <div className="backend-gpus">
                {backend.supportedGpus.slice(0, 4).map((gpu) => (
                  <span key={gpu} className="gpu-chip">
                    {gpu.replace("nvidia-", "").toUpperCase()}
                  </span>
                ))}
                {backend.supportedGpus.length > 4 && (
                  <span className="gpu-more">+{backend.supportedGpus.length - 4}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing Quick Reference */}
      <section className="dashboard-section pricing-quick">
        <div className="section-header">
          <h3>GPU Pricing</h3>
          <button className="btn-link" onClick={() => setActiveView("pricing")}>
            Full Pricing
          </button>
        </div>
        <div className="pricing-table">
          <div className="pricing-header">
            <span>GPU</span>
            <span>VRAM</span>
            <span>Economy</span>
            <span>Standard</span>
            <span>Priority</span>
          </div>
          {pricing?.gpuPricing.slice(0, 4).map((gpu) => (
            <div key={gpu.gpuType} className="pricing-row">
              <span className="gpu-name">{gpu.displayName}</span>
              <span className="gpu-vram">{gpu.vramGb}GB</span>
              <span className="price economy">{formatPrice(gpu.economyCentsPerHour)}/hr</span>
              <span className="price standard">{formatPrice(gpu.standardCentsPerHour)}/hr</span>
              <span className="price priority">{formatPrice(gpu.priorityCentsPerHour)}/hr</span>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Jobs */}
      {recentJobs.length > 0 && (
        <section className="dashboard-section recent-jobs">
          <div className="section-header">
            <h3>Recent Jobs</h3>
            <button className="btn-link" onClick={() => setActiveView("jobs")}>
              View All
            </button>
          </div>
          <div className="jobs-mini-list">
            {recentJobs.map((job) => (
              <ComputeJobCard
                key={job.id}
                job={job}
                compact
                onSelect={() => selectJob(job.id)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
