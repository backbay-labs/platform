/**
 * ActivitySparklineWidget - Compact activity visualization
 *
 * Shows:
 * - Sparkline of recent activity
 * - Current throughput
 * - Success rate indicator
 */

import React, { useMemo } from "react";
import type { KernelEvent } from "@/types";

interface ActivitySparklineWidgetProps {
  events: KernelEvent[];
  windowMinutes?: number;
  className?: string;
}

const SPARKLINE_BUCKETS = 24;

export function ActivitySparklineWidget({
  events,
  windowMinutes = 30,
  className = "",
}: ActivitySparklineWidgetProps) {
  const { buckets, maxCount, successRate, throughput } = useMemo(() => {
    const now = Date.now();
    const windowMs = windowMinutes * 60 * 1000;
    const bucketMs = windowMs / SPARKLINE_BUCKETS;

    // Initialize buckets
    const bucketCounts: number[] = new Array(SPARKLINE_BUCKETS).fill(0);
    let eventsInWindow = 0;
    let successCount = 0;
    let failCount = 0;

    // Count events into buckets
    for (const event of events) {
      if (!event.timestamp) continue;
      const eventTime = new Date(event.timestamp).getTime();
      const age = now - eventTime;

      if (age <= windowMs) {
        eventsInWindow++;
        const bucketIndex = Math.floor(age / bucketMs);
        if (bucketIndex >= 0 && bucketIndex < SPARKLINE_BUCKETS) {
          bucketCounts[SPARKLINE_BUCKETS - 1 - bucketIndex]++;
        }

        // Track success/fail for success rate
        if (event.type === "complete" || event.type === "success") {
          successCount++;
        } else if (event.type === "fail" || event.type === "failed") {
          failCount++;
        }
      }
    }

    const maxBucket = Math.max(...bucketCounts, 1);
    const total = successCount + failCount;
    const rate = total > 0 ? successCount / total : null;
    const perMinute = (eventsInWindow / windowMinutes).toFixed(1);

    return {
      buckets: bucketCounts,
      maxCount: maxBucket,
      successRate: rate,
      throughput: perMinute,
    };
  }, [events, windowMinutes]);

  // Success rate color
  const rateColor =
    successRate === null
      ? "var(--mc-text-tertiary)"
      : successRate >= 0.9
        ? "var(--signal-success)"
        : successRate >= 0.7
          ? "var(--signal-warning)"
          : "var(--signal-error)";

  const sparklineActiveFill = "var(--accent-primary)";
  const sparklineInactiveFill = "oklch(from var(--slate) l c h / 0.2)";

  return (
    <div className={`widget activity-sparkline-widget ${className}`}>
      <div className="widget-header">
        <span className="widget-title">Activity</span>
        <span className="widget-meta">{windowMinutes}m</span>
      </div>
      <div className="widget-content">
        {/* Sparkline */}
        <div className="sparkline-container">
          <svg
            className="sparkline-svg"
            viewBox={`0 0 ${SPARKLINE_BUCKETS * 4} 24`}
            preserveAspectRatio="none"
          >
            {buckets.map((count, i) => {
              const height = (count / maxCount) * 20;
              return (
                <rect
                  key={i}
                  x={i * 4}
                  y={22 - height}
                  width={3}
                  height={height}
                  fill={count > 0 ? sparklineActiveFill : sparklineInactiveFill}
                  rx={1}
                />
              );
            })}
          </svg>
        </div>

        {/* Stats row */}
        <div className="sparkline-stats">
          <div className="sparkline-stat">
            <span className="sparkline-stat-value">{throughput}</span>
            <span className="sparkline-stat-label">/min</span>
          </div>
          <div className="sparkline-stat">
            <span
              className="sparkline-stat-value"
              style={{ color: rateColor }}
            >
              {successRate === null ? "—" : `${Math.round(successRate * 100)}%`}
            </span>
            <span className="sparkline-stat-label">success</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ActivitySparklineWidget;
