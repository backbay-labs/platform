/**
 * ComputeJobsList - Filterable list of compute jobs
 */

import { useState, useCallback } from "react";
import { useCompute } from "../ComputeContext";
import { ComputeJobCard } from "./ComputeJobCard";
import type { JobStatus, JobType, ComputeTier } from "../types";

const STATUS_OPTIONS: { value: JobStatus; label: string }[] = [
  { value: "queued", label: "Queued" },
  { value: "routing", label: "Routing" },
  { value: "running", label: "Running" },
  { value: "completed", label: "Completed" },
  { value: "failed", label: "Failed" },
  { value: "cancelled", label: "Cancelled" },
];

const TYPE_OPTIONS: { value: JobType; label: string }[] = [
  { value: "inference", label: "Inference" },
  { value: "training", label: "Training" },
  { value: "render", label: "Render" },
  { value: "pipeline", label: "Pipeline" },
];

const TIER_OPTIONS: { value: ComputeTier; label: string }[] = [
  { value: "economy", label: "Economy" },
  { value: "standard", label: "Standard" },
  { value: "priority", label: "Priority" },
];

export function ComputeJobsList() {
  const { state, loadJobs, selectJob, setFilters, openConfigModal } = useCompute();
  const { jobs, loading, ui } = state;

  const [showFilters, setShowFilters] = useState(false);

  // Local filter state
  const [selectedStatuses, setSelectedStatuses] = useState<JobStatus[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<JobType[]>([]);
  const [selectedTiers, setSelectedTiers] = useState<ComputeTier[]>([]);

  const handleApplyFilters = useCallback(() => {
    const filters = {
      status: selectedStatuses.length > 0 ? selectedStatuses : undefined,
      jobType: selectedTypes.length > 0 ? selectedTypes : undefined,
      tier: selectedTiers.length > 0 ? selectedTiers : undefined,
    };
    setFilters(filters);
    loadJobs(filters);
  }, [selectedStatuses, selectedTypes, selectedTiers, setFilters, loadJobs]);

  const handleClearFilters = useCallback(() => {
    setSelectedStatuses([]);
    setSelectedTypes([]);
    setSelectedTiers([]);
    setFilters({});
    loadJobs();
  }, [setFilters, loadJobs]);

  const toggleStatus = (status: JobStatus) => {
    setSelectedStatuses((prev) =>
      prev.includes(status) ? prev.filter((s) => s !== status) : [...prev, status]
    );
  };

  const toggleType = (type: JobType) => {
    setSelectedTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  };

  const toggleTier = (tier: ComputeTier) => {
    setSelectedTiers((prev) =>
      prev.includes(tier) ? prev.filter((t) => t !== tier) : [...prev, tier]
    );
  };

  const hasActiveFilters =
    selectedStatuses.length > 0 || selectedTypes.length > 0 || selectedTiers.length > 0;

  // Group jobs by status for quick filtering
  const activeJobs = jobs.filter(
    (j) => j.status === "queued" || j.status === "routing" || j.status === "running"
  );
  const completedJobs = jobs.filter((j) => j.status === "completed");
  const failedJobs = jobs.filter((j) => j.status === "failed" || j.status === "cancelled");

  return (
    <div className="jobs-list-container">
      {/* Header */}
      <div className="jobs-header">
        <div className="jobs-title">
          <h2>Compute Jobs</h2>
          <span className="jobs-count">{jobs.length} jobs</span>
        </div>
        <div className="jobs-actions">
          <button
            className={`btn-filter ${showFilters ? "active" : ""}`}
            onClick={() => setShowFilters(!showFilters)}
          >
            Filters {hasActiveFilters && `(${selectedStatuses.length + selectedTypes.length + selectedTiers.length})`}
          </button>
          <button className="btn-refresh" onClick={() => loadJobs(ui.filters)}>
            Refresh
          </button>
          <button className="btn-new-job" onClick={() => openConfigModal()}>
            + New Job
          </button>
        </div>
      </div>

      {/* Filters Panel */}
      {showFilters && (
        <div className="filters-panel">
          <div className="filter-group">
            <label>Status</label>
            <div className="filter-chips">
              {STATUS_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  className={`filter-chip ${selectedStatuses.includes(opt.value) ? "selected" : ""}`}
                  onClick={() => toggleStatus(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="filter-group">
            <label>Type</label>
            <div className="filter-chips">
              {TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  className={`filter-chip ${selectedTypes.includes(opt.value) ? "selected" : ""}`}
                  onClick={() => toggleType(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="filter-group">
            <label>Tier</label>
            <div className="filter-chips">
              {TIER_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  className={`filter-chip ${selectedTiers.includes(opt.value) ? "selected" : ""}`}
                  onClick={() => toggleTier(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="filter-actions">
            <button className="btn-apply" onClick={handleApplyFilters}>
              Apply Filters
            </button>
            {hasActiveFilters && (
              <button className="btn-clear" onClick={handleClearFilters}>
                Clear All
              </button>
            )}
          </div>
        </div>
      )}

      {/* Quick Stats */}
      <div className="quick-stats">
        <div className="stat-chip active">
          <span className="stat-count">{activeJobs.length}</span>
          <span className="stat-label">Active</span>
        </div>
        <div className="stat-chip completed">
          <span className="stat-count">{completedJobs.length}</span>
          <span className="stat-label">Completed</span>
        </div>
        <div className="stat-chip failed">
          <span className="stat-count">{failedJobs.length}</span>
          <span className="stat-label">Failed</span>
        </div>
      </div>

      {/* Jobs Grid */}
      {loading.jobs ? (
        <div className="jobs-loading">
          <div className="loading-spinner" />
          <span>Loading jobs...</span>
        </div>
      ) : jobs.length === 0 ? (
        <div className="jobs-empty">
          <div className="empty-icon">~</div>
          <h3>No compute jobs yet</h3>
          <p>Submit your first GPU job to get started</p>
          <button className="btn-primary" onClick={() => openConfigModal()}>
            + New Job
          </button>
        </div>
      ) : (
        <div className="jobs-grid">
          {jobs.map((job) => (
            <ComputeJobCard
              key={job.id}
              job={job}
              onSelect={() => selectJob(job.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
