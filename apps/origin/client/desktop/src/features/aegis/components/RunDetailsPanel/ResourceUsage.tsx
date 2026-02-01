/**
 * ResourceUsage - Section 5 of RunDetailsPanel
 *
 * Displays resource consumption metrics:
 * - CPU usage (progress bar)
 * - Memory usage (progress bar)
 * - Network I/O rates
 *
 * Uses mock/randomized animated values until backend support.
 */

import { useState, useEffect } from "react";
import { SigilIcon } from "@/components/shared/SigilIcon";
import type { ShellRunStatus } from "@/services/aegisService";

export interface ResourceUsageProps {
  run: ShellRunStatus;
}

interface ResourceMetrics {
  cpu: number;
  memory: number;
  networkIn: number;
  networkOut: number;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B/s`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB/s`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB/s`;
}

export function ResourceUsage({ run }: ResourceUsageProps) {
  const [metrics, setMetrics] = useState<ResourceMetrics>({
    cpu: 0,
    memory: 0,
    networkIn: 0,
    networkOut: 0,
  });

  // Simulate resource metrics with animated values
  useEffect(() => {
    if (!run.running) {
      // Static values for stopped runs
      setMetrics({
        cpu: 0,
        memory: Math.random() * 20 + 10,
        networkIn: 0,
        networkOut: 0,
      });
      return;
    }

    // Animate values for running processes
    const interval = setInterval(() => {
      setMetrics((prev) => ({
        cpu: Math.max(5, Math.min(95, prev.cpu + (Math.random() - 0.5) * 20)),
        memory: Math.max(10, Math.min(80, prev.memory + (Math.random() - 0.5) * 5)),
        networkIn: Math.random() * 50000 + 1000,
        networkOut: Math.random() * 20000 + 500,
      }));
    }, 1500);

    // Initial values
    setMetrics({
      cpu: Math.random() * 40 + 20,
      memory: Math.random() * 30 + 20,
      networkIn: Math.random() * 30000 + 5000,
      networkOut: Math.random() * 10000 + 1000,
    });

    return () => clearInterval(interval);
  }, [run.running, run.runId]);

  return (
    <>
      <div className="run-details__section-header">
        <span className="run-details__section-icon">
          <SigilIcon name="cog" size={12} />
        </span>
        <h4 className="run-details__section-title">Resources</h4>
      </div>

      <div className="run-details__section-content">
        {/* CPU Usage */}
        <div className="resource-usage__metric">
          <div className="resource-usage__label">
            <span>CPU</span>
            <span className="resource-usage__value">{metrics.cpu.toFixed(0)}%</span>
          </div>
          <div className="resource-usage__bar">
            <div
              className="resource-usage__bar-fill resource-usage__bar-fill--cpu"
              style={{ width: `${metrics.cpu}%` }}
            />
          </div>
        </div>

        {/* Memory Usage */}
        <div className="resource-usage__metric">
          <div className="resource-usage__label">
            <span>Memory</span>
            <span className="resource-usage__value">{metrics.memory.toFixed(0)}%</span>
          </div>
          <div className="resource-usage__bar">
            <div
              className="resource-usage__bar-fill resource-usage__bar-fill--memory"
              style={{ width: `${metrics.memory}%` }}
            />
          </div>
        </div>

        {/* Network I/O */}
        <div className="resource-usage__network">
          <div className="resource-usage__network-row">
            <span className="resource-usage__network-icon">↓</span>
            <span className="resource-usage__network-value">{formatBytes(metrics.networkIn)}</span>
          </div>
          <div className="resource-usage__network-row">
            <span className="resource-usage__network-icon">↑</span>
            <span className="resource-usage__network-value">{formatBytes(metrics.networkOut)}</span>
          </div>
        </div>
      </div>

      <style>{`
        .resource-usage__metric {
          margin-bottom: var(--space-3);
        }

        .resource-usage__label {
          display: flex;
          justify-content: space-between;
          margin-bottom: var(--space-1);
          font-size: var(--text-xs);
          color: var(--text-tertiary);
        }

        .resource-usage__value {
          font-family: var(--font-mono);
          color: var(--text-primary);
        }

        .resource-usage__bar {
          height: 6px;
          background: oklch(20% 0 0);
          border-radius: 3px;
          overflow: hidden;
        }

        .resource-usage__bar-fill {
          height: 100%;
          border-radius: 3px;
          transition: width 0.5s ease-out;
        }

        .resource-usage__bar-fill--cpu {
          background: linear-gradient(90deg,
            var(--aegis-ward, oklch(70% 0.14 195)),
            var(--aegis-shield, oklch(65% 0.16 220))
          );
        }

        .resource-usage__bar-fill--memory {
          background: linear-gradient(90deg,
            oklch(70% 0.14 280),
            oklch(65% 0.18 300)
          );
        }

        .resource-usage__network {
          background: oklch(16% 0 0);
          border-radius: var(--radius-sm);
          padding: var(--space-2);
        }

        .resource-usage__network-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 2px 0;
        }

        .resource-usage__network-row:first-child {
          border-bottom: 1px solid oklch(20% 0 0);
          padding-bottom: var(--space-1);
          margin-bottom: var(--space-1);
        }

        .resource-usage__network-icon {
          font-size: var(--text-sm);
          color: var(--text-tertiary);
        }

        .resource-usage__network-row:first-child .resource-usage__network-icon {
          color: var(--signal-success);
        }

        .resource-usage__network-row:last-child .resource-usage__network-icon {
          color: oklch(70% 0.18 50);
        }

        .resource-usage__network-value {
          font-size: var(--text-xs);
          font-family: var(--font-mono);
          color: var(--text-primary);
        }
      `}</style>
    </>
  );
}

export default ResourceUsage;
