/**
 * MilestoneTracker - Visual tracker for work order milestones
 *
 * Shows progression through milestones with status indicators
 * and verification results.
 */

import type { Milestone, MilestoneStatus } from "../types";

interface MilestoneTrackerProps {
  milestones: Milestone[];
  currentMilestoneId?: string;
  isCreator: boolean;
  isWorker: boolean;
  onVerify?: (milestoneId: string) => void;
}

const STATUS_CONFIG: Record<
  MilestoneStatus,
  { icon: string; color: string; label: string }
> = {
  pending: {
    icon: "○",
    color: "oklch(55% 0.08 250)",
    label: "Pending",
  },
  in_progress: {
    icon: "◐",
    color: "oklch(70% 0.18 280)",
    label: "In Progress",
  },
  submitted: {
    icon: "◉",
    color: "oklch(78% 0.12 65)",
    label: "Submitted",
  },
  verifying: {
    icon: "⟳",
    color: "oklch(75% 0.12 200)",
    label: "Verifying",
  },
  approved: {
    icon: "●",
    color: "oklch(72% 0.16 145)",
    label: "Approved",
  },
  rejected: {
    icon: "✕",
    color: "oklch(65% 0.22 25)",
    label: "Rejected",
  },
  disputed: {
    icon: "!",
    color: "oklch(75% 0.16 40)",
    label: "Disputed",
  },
};

export function MilestoneTracker({
  milestones,
  currentMilestoneId,
  isCreator,
  isWorker,
  onVerify,
}: MilestoneTrackerProps) {
  return (
    <div className="milestone-tracker">
      {milestones.map((milestone, index) => {
        const status = STATUS_CONFIG[milestone.status];
        const isCurrent = milestone.id === currentMilestoneId;
        const isLast = index === milestones.length - 1;

        return (
          <div
            key={milestone.id}
            className={`milestone-item ${isCurrent ? "current" : ""} ${milestone.status}`}
          >
            {/* Timeline connector */}
            <div className="milestone-timeline">
              <div
                className="milestone-icon"
                style={{ color: status.color, borderColor: status.color }}
              >
                {status.icon}
              </div>
              {!isLast && <div className="timeline-line" />}
            </div>

            {/* Content */}
            <div className="milestone-content">
              <div className="milestone-header">
                <h4 className="milestone-title">
                  <span className="milestone-index">{index + 1}.</span>
                  {milestone.title}
                </h4>
                <span
                  className="milestone-status"
                  style={{ color: status.color }}
                >
                  {status.label}
                </span>
              </div>

              <p className="milestone-description">{milestone.description}</p>

              {/* Deliverables */}
              <div className="milestone-deliverables">
                <span className="deliverables-label">Deliverables:</span>
                <ul>
                  {milestone.deliverables.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </div>

              {/* Verification requirements */}
              <div className="milestone-verifiers">
                <span className="verifiers-label">Verification:</span>
                <div className="verifier-list">
                  {milestone.verifierRequirements.map((req) => (
                    <div key={req.id} className="verifier-item">
                      <span className={`verifier-type ${req.type}`}>
                        {req.type === "gate" ? "⚙" : "👁"}
                      </span>
                      <span className="verifier-desc">{req.description}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Verification result */}
              {milestone.verificationResult && (
                <div
                  className={`verification-result ${
                    milestone.verificationResult.passed ? "passed" : "failed"
                  }`}
                >
                  <div className="result-header">
                    <span className="result-icon">
                      {milestone.verificationResult.passed ? "✓" : "✕"}
                    </span>
                    <span className="result-label">
                      Verification {milestone.verificationResult.passed ? "Passed" : "Failed"}
                    </span>
                    <span className="result-score">
                      Score: {Math.round(milestone.verificationResult.score * 100)}%
                    </span>
                  </div>
                  <div className="gate-results">
                    {milestone.verificationResult.gateResults.map((result) => (
                      <div
                        key={result.requirementId}
                        className={`gate-result ${result.passed ? "passed" : "failed"}`}
                      >
                        <span className="gate-icon">
                          {result.passed ? "✓" : "✕"}
                        </span>
                        <span className="gate-name">{result.gateName}</span>
                        <span className="gate-score">
                          {Math.round(result.score * 100)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Submitted artifacts */}
              {milestone.submissionArtifacts && milestone.submissionArtifacts.length > 0 && (
                <div className="milestone-artifacts">
                  <span className="artifacts-label">Submitted Artifacts:</span>
                  <div className="artifact-list">
                    {milestone.submissionArtifacts.map((artifact) => (
                      <a
                        key={artifact.id}
                        href={artifact.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="artifact-item"
                      >
                        <span className="artifact-icon">
                          {artifact.type === "file" && "📄"}
                          {artifact.type === "link" && "🔗"}
                          {artifact.type === "commit" && "⌥"}
                          {artifact.type === "asset" && "🎨"}
                        </span>
                        <span className="artifact-name">{artifact.name}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Payment info */}
              {milestone.paidAt && (
                <div className="milestone-payment">
                  <span className="payment-label">Paid:</span>
                  <span className="payment-amount">
                    ${(milestone.amountCents / 100).toFixed(2)}
                  </span>
                  <span className="payment-date">
                    {new Date(milestone.paidAt).toLocaleDateString()}
                  </span>
                </div>
              )}

              {/* Actions */}
              {isCurrent && milestone.status === "submitted" && isCreator && onVerify && (
                <div className="milestone-actions">
                  <button
                    className="verify-btn"
                    onClick={() => onVerify(milestone.id)}
                  >
                    Run Verification Gates
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
