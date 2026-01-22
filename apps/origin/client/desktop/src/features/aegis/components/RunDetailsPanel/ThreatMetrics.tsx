/**
 * ThreatMetrics - Section 4 of RunDetailsPanel
 *
 * Displays threat and security metrics:
 * - Total events count
 * - Violations count
 * - Threats blocked
 */

import { SigilIcon } from "@/components/shared/SigilIcon";
import type { ShellRunStatus } from "@/services/aegisService";

export interface ThreatMetricsProps {
  run: ShellRunStatus;
}

export function ThreatMetrics({ run }: ThreatMetricsProps) {
  // Calculate threat level based on violations
  const threatLevel =
    run.violationCount === 0
      ? "low"
      : run.violationCount < 3
        ? "medium"
        : run.violationCount < 6
          ? "high"
          : "critical";

  return (
    <>
      <div className="run-details__section-header">
        <span className="run-details__section-icon">
          <SigilIcon name="shield" size={12} />
        </span>
        <h4 className="run-details__section-title">Threats</h4>
      </div>

      <div className="run-details__section-content">
        {/* Threat level indicator */}
        <div className={`threat-metrics__level threat-metrics__level--${threatLevel}`}>
          <span className="threat-metrics__level-label">Threat Level</span>
          <span className="threat-metrics__level-value">{threatLevel.toUpperCase()}</span>
        </div>

        {/* Metrics */}
        <div className="threat-metrics__stats">
          <div className="threat-metrics__stat">
            <span className="threat-metrics__stat-value">{run.eventCount}</span>
            <span className="threat-metrics__stat-label">Events</span>
          </div>
          <div className="threat-metrics__stat threat-metrics__stat--violations">
            <span className="threat-metrics__stat-value">{run.violationCount}</span>
            <span className="threat-metrics__stat-label">Violations</span>
          </div>
          <div className="threat-metrics__stat threat-metrics__stat--blocked">
            <span className="threat-metrics__stat-value">{run.violationCount}</span>
            <span className="threat-metrics__stat-label">Blocked</span>
          </div>
        </div>
      </div>

      <style>{`
        .threat-metrics__level {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: var(--space-2) var(--space-3);
          border-radius: var(--radius-md);
          margin-bottom: var(--space-3);
        }

        .threat-metrics__level--low {
          background: oklch(72% 0.16 145 / 0.1);
          border: 1px solid oklch(72% 0.16 145 / 0.3);
        }

        .threat-metrics__level--medium {
          background: oklch(75% 0.15 85 / 0.1);
          border: 1px solid oklch(75% 0.15 85 / 0.3);
        }

        .threat-metrics__level--high {
          background: oklch(70% 0.18 50 / 0.1);
          border: 1px solid oklch(70% 0.18 50 / 0.3);
        }

        .threat-metrics__level--critical {
          background: oklch(65% 0.22 25 / 0.1);
          border: 1px solid oklch(65% 0.22 25 / 0.3);
        }

        .threat-metrics__level-label {
          font-size: var(--text-xs);
          color: var(--text-tertiary);
        }

        .threat-metrics__level-value {
          font-size: var(--text-xs);
          font-weight: var(--font-semibold);
          font-family: var(--font-mono);
        }

        .threat-metrics__level--low .threat-metrics__level-value {
          color: var(--signal-success);
        }

        .threat-metrics__level--medium .threat-metrics__level-value {
          color: oklch(75% 0.15 85);
        }

        .threat-metrics__level--high .threat-metrics__level-value {
          color: oklch(70% 0.18 50);
        }

        .threat-metrics__level--critical .threat-metrics__level-value {
          color: var(--signal-error);
        }

        .threat-metrics__stats {
          display: flex;
          flex-direction: column;
          gap: var(--space-2);
        }

        .threat-metrics__stat {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: var(--space-2);
          background: oklch(16% 0 0);
          border-radius: var(--radius-sm);
        }

        .threat-metrics__stat-value {
          font-size: var(--text-base);
          font-weight: var(--font-semibold);
          font-family: var(--font-mono);
          color: var(--text-primary);
        }

        .threat-metrics__stat-label {
          font-size: var(--text-xs);
          color: var(--text-tertiary);
        }

        .threat-metrics__stat--violations .threat-metrics__stat-value {
          color: ${run.violationCount > 0 ? "var(--signal-error)" : "var(--text-primary)"};
        }

        .threat-metrics__stat--blocked .threat-metrics__stat-value {
          color: ${run.violationCount > 0 ? "oklch(70% 0.18 50)" : "var(--text-primary)"};
        }
      `}</style>
    </>
  );
}

export default ThreatMetrics;
