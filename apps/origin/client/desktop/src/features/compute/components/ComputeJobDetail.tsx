/**
 * ComputeJobDetail - Detailed view of a single compute job
 */

import { useState, useEffect } from "react";
import { useCompute } from "../ComputeContext";
import { computeService } from "../computeService";
import type { RunReceipt } from "../types";

const STATUS_CONFIG = {
  queued: { label: "Queued", icon: "..." },
  routing: { label: "Routing", icon: "~" },
  running: { label: "Running", icon: ">" },
  completed: { label: "Completed", icon: "*" },
  failed: { label: "Failed", icon: "!" },
  cancelled: { label: "Cancelled", icon: "x" },
};

export function ComputeJobDetail() {
  const { state, selectJob, cancelJob, openConfigModal, formatPrice } = useCompute();
  const { jobs, backends, ui } = state;

  const [receipt, setReceipt] = useState<RunReceipt | null>(null);
  const [showLogs, setShowLogs] = useState(false);

  const job = jobs.find((j) => j.id === ui.selectedJobId);

  useEffect(() => {
    if (job?.status === "completed" && job.runReceiptHash) {
      computeService.getRunReceipt(job.id).then(setReceipt);
    }
  }, [job?.id, job?.status, job?.runReceiptHash]);

  if (!job) return null;

  const status = STATUS_CONFIG[job.status];
  const backend = backends.find((b) => b.backend === job.backend);
  const isActive = job.status === "queued" || job.status === "routing" || job.status === "running";

  const formatTime = (iso: string) => {
    return new Date(iso).toLocaleString();
  };

  const handleCancel = async () => {
    if (confirm("Cancel this job?")) {
      await cancelJob(job.id);
    }
  };

  const handleRetry = () => {
    openConfigModal({
      name: `${job.name} (retry)`,
      description: job.description,
      jobType: job.jobType,
      gpuType: job.config.gpuType,
      gpuCount: job.config.gpuCount,
      memoryGb: job.config.memoryGb,
      timeoutHours: job.config.timeoutHours,
      tier: job.tier,
      inputManifest: job.config.inputManifest,
      outputLocation: job.config.outputLocation,
      dockerImage: job.config.dockerImage,
      entrypoint: job.config.entrypoint,
    });
    selectJob(null);
  };

  return (
    <div className="job-detail-overlay" onClick={() => selectJob(null)}>
      <div className="job-detail-panel" onClick={(e) => e.stopPropagation()}>
        <div className="detail-header">
          <div className="detail-title">
            <span className={`status-icon ${job.status}`}>{status.icon}</span>
            <h2>{job.name}</h2>
          </div>
          <button className="btn-close" onClick={() => selectJob(null)}>
            &times;
          </button>
        </div>

        <div className="detail-content">
          {/* Status Banner */}
          <div className={`status-banner ${job.status}`}>
            <span className="status-label">{status.label}</span>
            {isActive && (
              <div className="progress-inline">
                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${job.progress}%` }} />
                </div>
                <span className="progress-text">{job.progress}%</span>
              </div>
            )}
          </div>

          {/* Current Step */}
          {isActive && job.currentStep && (
            <div className="current-step">
              <span className="step-label">Current step:</span>
              <span className="step-value">{job.currentStep}</span>
            </div>
          )}

          {/* Error Message */}
          {job.status === "failed" && job.errorMessage && (
            <div className="error-banner">
              <span className="error-icon">!</span>
              <span className="error-text">{job.errorMessage}</span>
            </div>
          )}

          {/* Job Info */}
          <section className="detail-section">
            <h3>Job Details</h3>
            <div className="info-grid">
              <div className="info-item">
                <span className="label">Job ID</span>
                <code className="value">{job.id}</code>
              </div>
              <div className="info-item">
                <span className="label">Type</span>
                <span className="value capitalize">{job.jobType}</span>
              </div>
              <div className="info-item">
                <span className="label">Tier</span>
                <span className="value tier-badge" data-tier={job.tier}>
                  {job.tier}
                </span>
              </div>
              <div className="info-item">
                <span className="label">Backend</span>
                <span className="value">{backend?.displayName || job.backend || "Routing..."}</span>
              </div>
            </div>
            {job.description && <p className="job-description">{job.description}</p>}
          </section>

          {/* Configuration */}
          <section className="detail-section">
            <h3>Configuration</h3>
            <div className="info-grid">
              <div className="info-item">
                <span className="label">GPU</span>
                <span className="value">
                  {job.config.gpuCount}× {job.config.gpuType.replace("nvidia-", "").toUpperCase()}
                </span>
              </div>
              <div className="info-item">
                <span className="label">Memory</span>
                <span className="value">{job.config.memoryGb} GB</span>
              </div>
              <div className="info-item">
                <span className="label">Timeout</span>
                <span className="value">{job.config.timeoutHours} hours</span>
              </div>
              <div className="info-item">
                <span className="label">GPU Hours</span>
                <span className="value">{job.gpuHours.toFixed(2)}</span>
              </div>
            </div>
          </section>

          {/* Input/Output */}
          <section className="detail-section">
            <h3>Input & Output</h3>
            <div className="io-list">
              <div className="io-item">
                <span className="label">Input</span>
                <code>{job.config.inputManifest}</code>
              </div>
              <div className="io-item">
                <span className="label">Output</span>
                <code>{job.config.outputLocation}</code>
              </div>
              {job.config.dockerImage && (
                <div className="io-item">
                  <span className="label">Docker Image</span>
                  <code>{job.config.dockerImage}</code>
                </div>
              )}
              {job.outputManifest && (
                <div className="io-item">
                  <span className="label">Output Manifest</span>
                  <code>{job.outputManifest}</code>
                </div>
              )}
            </div>
          </section>

          {/* Billing */}
          <section className="detail-section">
            <h3>Billing</h3>
            <div className="billing-summary">
              <div className="billing-row">
                <span>Wholesale cost</span>
                <span>{formatPrice(job.costWholesaleCents)}</span>
              </div>
              <div className="billing-row">
                <span>Platform fee ({job.tier} tier)</span>
                <span>{formatPrice(job.marginCents)}</span>
              </div>
              <div className="billing-row total">
                <span>Total</span>
                <span>{formatPrice(job.costUserCents)}</span>
              </div>
            </div>
          </section>

          {/* Timestamps */}
          <section className="detail-section">
            <h3>Timeline</h3>
            <div className="timeline">
              <div className="timeline-item">
                <span className="time-label">Created</span>
                <span className="time-value">{formatTime(job.createdAt)}</span>
              </div>
              {job.startedAt && (
                <div className="timeline-item">
                  <span className="time-label">Started</span>
                  <span className="time-value">{formatTime(job.startedAt)}</span>
                </div>
              )}
              {job.completedAt && (
                <div className="timeline-item">
                  <span className="time-label">
                    {job.status === "completed" ? "Completed" : "Ended"}
                  </span>
                  <span className="time-value">{formatTime(job.completedAt)}</span>
                </div>
              )}
            </div>
          </section>

          {/* Run Receipt */}
          {receipt && (
            <section className="detail-section receipt-section">
              <h3>Run Receipt (Proof of Work)</h3>
              <div className="receipt-card">
                <div className="receipt-hash">
                  <span className="label">Receipt Hash</span>
                  <code>{receipt.receiptHash}</code>
                </div>
                <div className="receipt-hashes">
                  <div className="hash-item">
                    <span className="label">Input Hash</span>
                    <code>{receipt.inputHash.slice(0, 18)}...</code>
                  </div>
                  <div className="hash-item">
                    <span className="label">Output Hash</span>
                    <code>{receipt.outputHash.slice(0, 18)}...</code>
                  </div>
                  <div className="hash-item">
                    <span className="label">Log Hash</span>
                    <code>{receipt.logHash.slice(0, 18)}...</code>
                  </div>
                </div>
                {receipt.attestationId && (
                  <div className="attestation">
                    <span className="label">On-chain Attestation</span>
                    <code>{receipt.attestationId}</code>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Logs */}
          {job.logs && job.logs.length > 0 && (
            <section className="detail-section">
              <div className="section-header">
                <h3>Logs</h3>
                <button className="btn-toggle" onClick={() => setShowLogs(!showLogs)}>
                  {showLogs ? "Hide" : "Show"}
                </button>
              </div>
              {showLogs && (
                <pre className="logs-output">
                  {job.logs.join("\n")}
                </pre>
              )}
            </section>
          )}
        </div>

        {/* Actions */}
        <div className="detail-footer">
          {isActive && (
            <button className="btn-cancel" onClick={handleCancel}>
              Cancel Job
            </button>
          )}
          {job.status === "failed" && (
            <button className="btn-retry" onClick={handleRetry}>
              Retry Job
            </button>
          )}
          {job.status === "completed" && (
            <>
              {job.outputManifest && (
                <button className="btn-primary">Download Output</button>
              )}
              {receipt && (
                <button className="btn-secondary">Export Receipt</button>
              )}
            </>
          )}
          <button className="btn-secondary" onClick={() => selectJob(null)}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
