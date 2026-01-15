/**
 * ComputeConfigModal - Job submission form with cost estimation
 */

import { useState, useEffect, useCallback } from "react";
import { useCompute } from "../ComputeContext";
import type {
  JobFormData,
  JobType,
  GPUType,
  ComputeTier,
  CostEstimate,
  RoutingDecision,
} from "../types";

const JOB_TYPES: { value: JobType; label: string; description: string }[] = [
  { value: "inference", label: "Inference", description: "Run model predictions" },
  { value: "training", label: "Training", description: "Train or fine-tune models" },
  { value: "render", label: "Render", description: "3D rendering and generation" },
  { value: "pipeline", label: "Pipeline", description: "Multi-step fab pipeline" },
];

const DEFAULT_FORM: JobFormData = {
  name: "",
  description: "",
  jobType: "inference",
  gpuType: "nvidia-t4",
  gpuCount: 1,
  memoryGb: 16,
  timeoutHours: 1,
  tier: "standard",
  inputManifest: "",
  outputLocation: "",
};

export function ComputeConfigModal() {
  const {
    state,
    submitJob,
    closeConfigModal,
    estimateCost,
    selectBackend,
    formatPrice,
    formatDuration,
  } = useCompute();

  const { pricing, backends, loading, ui } = state;

  const [form, setForm] = useState<JobFormData>(() => ({
    ...DEFAULT_FORM,
    ...ui.prefilledConfig,
  }));
  const [estimate, setEstimate] = useState<CostEstimate | null>(null);
  const [routing, setRouting] = useState<RoutingDecision | null>(null);
  const [step, setStep] = useState<"config" | "review">("config");
  const [error, setError] = useState<string | null>(null);

  // Update estimate when config changes
  useEffect(() => {
    const updateEstimate = async () => {
      try {
        const est = await estimateCost(form.gpuType, form.gpuCount, form.timeoutHours, form.tier);
        setEstimate(est);

        const route = await selectBackend(form.gpuType, form.tier);
        setRouting(route);
      } catch {
        // Silent fail for estimate
      }
    };

    updateEstimate();
  }, [form.gpuType, form.gpuCount, form.timeoutHours, form.tier, estimateCost, selectBackend]);

  const handleChange = useCallback(
    (field: keyof JobFormData, value: string | number) => {
      setForm((prev) => ({ ...prev, [field]: value }));
      setError(null);
    },
    []
  );

  const validateConfig = (): boolean => {
    if (!form.name.trim()) {
      setError("Job name is required");
      return false;
    }
    if (!form.inputManifest.trim()) {
      setError("Input manifest is required");
      return false;
    }
    if (!form.outputLocation.trim()) {
      setError("Output location is required");
      return false;
    }
    return true;
  };

  const handleContinue = () => {
    if (validateConfig()) {
      setStep("review");
    }
  };

  const handleSubmit = async () => {
    if (!validateConfig()) return;

    try {
      await submitJob(form);
      closeConfigModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit job");
    }
  };

  if (!ui.configModalOpen) return null;

  const selectedGpu = pricing?.gpuPricing.find((g) => g.gpuType === form.gpuType);
  const selectedTier = pricing?.tiers.find((t) => t.tier === form.tier);

  return (
    <div className="compute-modal-overlay" onClick={closeConfigModal}>
      <div className="compute-modal" onClick={(e) => e.stopPropagation()}>
        <div className="compute-modal-header">
          <h2>{step === "config" ? "Configure Compute Job" : "Review & Submit"}</h2>
          <button className="modal-close" onClick={closeConfigModal}>
            &times;
          </button>
        </div>

        {error && <div className="compute-error">{error}</div>}

        {step === "config" ? (
          <div className="compute-modal-content">
            {/* Job Info */}
            <section className="config-section">
              <h3>Job Details</h3>
              <div className="form-grid">
                <div className="form-field">
                  <label>Job Name *</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => handleChange("name", e.target.value)}
                    placeholder="My compute job"
                  />
                </div>
                <div className="form-field">
                  <label>Job Type</label>
                  <select
                    value={form.jobType}
                    onChange={(e) => handleChange("jobType", e.target.value as JobType)}
                  >
                    {JOB_TYPES.map((jt) => (
                      <option key={jt.value} value={jt.value}>
                        {jt.label}
                      </option>
                    ))}
                  </select>
                  <span className="field-hint">
                    {JOB_TYPES.find((jt) => jt.value === form.jobType)?.description}
                  </span>
                </div>
                <div className="form-field full-width">
                  <label>Description</label>
                  <textarea
                    value={form.description}
                    onChange={(e) => handleChange("description", e.target.value)}
                    placeholder="Optional description of what this job does..."
                    rows={2}
                  />
                </div>
              </div>
            </section>

            {/* GPU Configuration */}
            <section className="config-section">
              <h3>GPU Configuration</h3>
              <div className="form-grid">
                <div className="form-field">
                  <label>GPU Type</label>
                  <select
                    value={form.gpuType}
                    onChange={(e) => handleChange("gpuType", e.target.value as GPUType)}
                  >
                    {pricing?.gpuPricing.map((gpu) => (
                      <option key={gpu.gpuType} value={gpu.gpuType} disabled={!gpu.available}>
                        {gpu.displayName} ({gpu.vramGb}GB)
                        {!gpu.available && " - Unavailable"}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label>GPU Count</label>
                  <select
                    value={form.gpuCount}
                    onChange={(e) => handleChange("gpuCount", parseInt(e.target.value))}
                  >
                    {[1, 2, 4, 8].map((count) => (
                      <option key={count} value={count}>
                        {count} GPU{count > 1 ? "s" : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label>Memory (GB)</label>
                  <select
                    value={form.memoryGb}
                    onChange={(e) => handleChange("memoryGb", parseInt(e.target.value))}
                  >
                    {[16, 32, 64, 128, 256].map((mem) => (
                      <option key={mem} value={mem}>
                        {mem} GB
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label>Timeout</label>
                  <select
                    value={form.timeoutHours}
                    onChange={(e) => handleChange("timeoutHours", parseFloat(e.target.value))}
                  >
                    {[0.5, 1, 2, 4, 8, 12, 24, 48].map((hours) => (
                      <option key={hours} value={hours}>
                        {formatDuration(hours)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>

            {/* Service Tier */}
            <section className="config-section">
              <h3>Service Tier</h3>
              <div className="tier-options">
                {pricing?.tiers.map((tier) => (
                  <div
                    key={tier.tier}
                    className={`tier-option ${form.tier === tier.tier ? "selected" : ""}`}
                    onClick={() => handleChange("tier", tier.tier as ComputeTier)}
                  >
                    <div className="tier-header">
                      <span className="tier-name">{tier.displayName}</span>
                      <span className="tier-margin">+{tier.marginPercent}%</span>
                    </div>
                    <p className="tier-description">{tier.description}</p>
                    <div className="tier-details">
                      <span>SLA: {tier.slaUptime}</span>
                      <span>Support: {tier.supportResponse}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Input/Output */}
            <section className="config-section">
              <h3>Input & Output</h3>
              <div className="form-grid">
                <div className="form-field full-width">
                  <label>Input Manifest *</label>
                  <input
                    type="text"
                    value={form.inputManifest}
                    onChange={(e) => handleChange("inputManifest", e.target.value)}
                    placeholder="cyntra://inputs/my-data/manifest.json"
                  />
                  <span className="field-hint">
                    URI to the input manifest (cyntra://, s3://, or local path)
                  </span>
                </div>
                <div className="form-field full-width">
                  <label>Output Location *</label>
                  <input
                    type="text"
                    value={form.outputLocation}
                    onChange={(e) => handleChange("outputLocation", e.target.value)}
                    placeholder="cyntra://outputs/my-job/"
                  />
                  <span className="field-hint">
                    Where to write job outputs
                  </span>
                </div>
                <div className="form-field full-width">
                  <label>Docker Image (Optional)</label>
                  <input
                    type="text"
                    value={form.dockerImage || ""}
                    onChange={(e) => handleChange("dockerImage", e.target.value)}
                    placeholder="ghcr.io/cyntra/fab-runner:latest"
                  />
                </div>
              </div>
            </section>

            {/* Cost Preview */}
            {estimate && (
              <section className="config-section cost-preview">
                <h3>Estimated Cost</h3>
                <div className="cost-breakdown">
                  <div className="cost-row">
                    <span>
                      {selectedGpu?.displayName} × {form.gpuCount} × {formatDuration(form.timeoutHours)}
                    </span>
                    <span>{formatPrice(estimate.userCostCents)}</span>
                  </div>
                  <div className="cost-row tier-row">
                    <span>{selectedTier?.displayName} tier (+{selectedTier?.marginPercent}%)</span>
                    <span className="included">Included</span>
                  </div>
                  <div className="cost-row total">
                    <span>Total</span>
                    <span>{formatPrice(estimate.userCostCents)}</span>
                  </div>
                </div>
              </section>
            )}
          </div>
        ) : (
          <div className="compute-modal-content review-step">
            {/* Review Summary */}
            <section className="review-section">
              <h3>Job Summary</h3>
              <div className="review-grid">
                <div className="review-item">
                  <span className="label">Name</span>
                  <span className="value">{form.name}</span>
                </div>
                <div className="review-item">
                  <span className="label">Type</span>
                  <span className="value">{JOB_TYPES.find((j) => j.value === form.jobType)?.label}</span>
                </div>
                <div className="review-item">
                  <span className="label">GPU</span>
                  <span className="value">
                    {form.gpuCount}× {selectedGpu?.displayName}
                  </span>
                </div>
                <div className="review-item">
                  <span className="label">Tier</span>
                  <span className="value">{selectedTier?.displayName}</span>
                </div>
                <div className="review-item">
                  <span className="label">Timeout</span>
                  <span className="value">{formatDuration(form.timeoutHours)}</span>
                </div>
                <div className="review-item">
                  <span className="label">Memory</span>
                  <span className="value">{form.memoryGb} GB</span>
                </div>
              </div>
            </section>

            {/* Routing Decision */}
            {routing && (
              <section className="review-section">
                <h3>Backend Routing</h3>
                <div className="routing-decision">
                  <div className="selected-backend">
                    <span className="backend-name">
                      {backends.find((b) => b.backend === routing.selectedBackend)?.displayName}
                    </span>
                    <span className="routing-reason">{routing.reason}</span>
                  </div>
                  <div className="routing-details">
                    <span>Est. queue: {routing.estimatedQueueTime}</span>
                    {routing.alternativeBackends.length > 0 && (
                      <span className="alternatives">
                        Fallbacks: {routing.alternativeBackends.map((b) =>
                          backends.find((be) => be.backend === b)?.displayName
                        ).join(", ")}
                      </span>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* Final Cost */}
            {estimate && (
              <section className="review-section final-cost">
                <h3>Final Cost</h3>
                <div className="cost-final">
                  <span className="amount">{formatPrice(estimate.userCostCents)}</span>
                  <span className="details">
                    {formatDuration(form.timeoutHours)} max • {form.gpuCount}× {selectedGpu?.displayName}
                  </span>
                </div>
                <p className="cost-note">
                  You'll only be charged for actual GPU time used. If your job completes early,
                  unused time will not be billed.
                </p>
              </section>
            )}

            {/* Input/Output Review */}
            <section className="review-section">
              <h3>Input & Output</h3>
              <div className="io-review">
                <div className="io-item">
                  <span className="label">Input</span>
                  <code>{form.inputManifest}</code>
                </div>
                <div className="io-item">
                  <span className="label">Output</span>
                  <code>{form.outputLocation}</code>
                </div>
                {form.dockerImage && (
                  <div className="io-item">
                    <span className="label">Image</span>
                    <code>{form.dockerImage}</code>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        <div className="compute-modal-footer">
          {step === "config" ? (
            <>
              <button className="btn-secondary" onClick={closeConfigModal}>
                Cancel
              </button>
              <button className="btn-primary" onClick={handleContinue}>
                Review Job
              </button>
            </>
          ) : (
            <>
              <button className="btn-secondary" onClick={() => setStep("config")}>
                Back
              </button>
              <button
                className="btn-primary submit-btn"
                onClick={handleSubmit}
                disabled={loading.submitting}
              >
                {loading.submitting ? "Submitting..." : `Submit Job (${estimate ? formatPrice(estimate.userCostCents) : "..."})`}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
