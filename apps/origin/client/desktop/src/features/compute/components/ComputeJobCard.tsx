/**
 * ComputeJobCard - Individual job display with progress and actions
 */

import { useCompute } from "../ComputeContext";
import type { ComputeJob } from "../types";

interface ComputeJobCardProps {
  job: ComputeJob;
  onSelect?: () => void;
  compact?: boolean;
}

const STATUS_CONFIG: Record<
  ComputeJob["status"],
  { label: string; className: string; icon: string }
> = {
  queued: { label: "Queued", className: "status-queued", icon: "..." },
  routing: { label: "Routing", className: "status-routing", icon: "~" },
  running: { label: "Running", className: "status-running", icon: ">" },
  completed: { label: "Completed", className: "status-completed", icon: "*" },
  failed: { label: "Failed", className: "status-failed", icon: "!" },
  cancelled: { label: "Cancelled", className: "status-cancelled", icon: "x" },
};

const JOB_TYPE_LABELS: Record<ComputeJob["jobType"], string> = {
  inference: "Inference",
  training: "Training",
  render: "Render",
  pipeline: "Pipeline",
};

export function ComputeJobCard({ job, onSelect, compact = false }: ComputeJobCardProps) {
  const { cancelJob, formatPrice, state } = useCompute();
  const { backends } = state;

  const status = STATUS_CONFIG[job.status];
  const isActive = job.status === "queued" || job.status === "routing" || job.status === "running";
  const backend = backends.find((b) => b.backend === job.backend);

  const formatTime = (iso: string) => {
    const date = new Date(iso);
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const handleCancel = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Cancel this job?")) {
      await cancelJob(job.id);
    }
  };

  if (compact) {
    return (
      <div className={`job-card compact ${status.className}`} onClick={onSelect}>
        <div className="job-card-header">
          <span className="status-icon">{status.icon}</span>
          <span className="job-name">{job.name}</span>
          <span className="job-type">{JOB_TYPE_LABELS[job.jobType]}</span>
        </div>
        {isActive && (
          <div className="job-progress-bar">
            <div className="progress-fill" style={{ width: `${job.progress}%` }} />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`job-card ${status.className}`} onClick={onSelect}>
      <div className="job-card-header">
        <div className="job-title">
          <span className="status-badge">
            <span className="status-icon">{status.icon}</span>
            {status.label}
          </span>
          <h4 className="job-name">{job.name}</h4>
        </div>
        <span className="job-type-badge">{JOB_TYPE_LABELS[job.jobType]}</span>
      </div>

      {job.description && <p className="job-description">{job.description}</p>}

      <div className="job-config">
        <div className="config-item">
          <span className="label">GPU</span>
          <span className="value">
            {job.config.gpuCount}× {job.config.gpuType.replace("nvidia-", "").toUpperCase()}
          </span>
        </div>
        <div className="config-item">
          <span className="label">Backend</span>
          <span className="value">{backend?.displayName || job.backend || "Routing..."}</span>
        </div>
        <div className="config-item">
          <span className="label">Tier</span>
          <span className="value tier-badge" data-tier={job.tier}>
            {job.tier}
          </span>
        </div>
        <div className="config-item">
          <span className="label">Cost</span>
          <span className="value">{formatPrice(job.costUserCents)}</span>
        </div>
      </div>

      {/* Progress Section */}
      {isActive && (
        <div className="job-progress">
          <div className="progress-header">
            <span className="progress-step">{job.currentStep || "Initializing..."}</span>
            <span className="progress-percent">{job.progress}%</span>
          </div>
          <div className="progress-bar">
            <div
              className="progress-fill"
              style={{ width: `${job.progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Error Message */}
      {job.status === "failed" && job.errorMessage && (
        <div className="job-error">
          <span className="error-icon">!</span>
          <span className="error-message">{job.errorMessage}</span>
        </div>
      )}

      {/* Timestamps */}
      <div className="job-timestamps">
        <span className="timestamp">Created: {formatTime(job.createdAt)}</span>
        {job.startedAt && (
          <span className="timestamp">Started: {formatTime(job.startedAt)}</span>
        )}
        {job.completedAt && (
          <span className="timestamp">
            {job.status === "completed" ? "Completed" : "Ended"}: {formatTime(job.completedAt)}
          </span>
        )}
      </div>

      {/* Actions */}
      <div className="job-actions">
        {isActive && (
          <button className="btn-cancel" onClick={handleCancel}>
            Cancel
          </button>
        )}
        {job.status === "completed" && job.runReceiptHash && (
          <button className="btn-receipt" onClick={onSelect}>
            View Receipt
          </button>
        )}
        {job.status === "completed" && job.outputManifest && (
          <button className="btn-output" onClick={onSelect}>
            View Output
          </button>
        )}
        {job.status === "failed" && (
          <button className="btn-retry" onClick={onSelect}>
            Retry
          </button>
        )}
      </div>
    </div>
  );
}
