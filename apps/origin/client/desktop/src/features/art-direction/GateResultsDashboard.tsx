/**
 * GateResultsDashboard - Theme Adherence Gate Results Visualization
 *
 * Displays comprehensive gate results:
 * - Overall pass/fail status with score
 * - Per-critic breakdown with metrics
 * - Violations and warnings
 * - Historical trend (optional)
 */

import React, { useMemo } from "react";
import "./art-direction.css";

// Types matching Python critic outputs
interface CriticResult {
  name: string;
  score: number;
  passed: boolean;
  metrics: Record<string, number | string | boolean>;
  violations: string[];
  warnings: string[];
}

interface GateResult {
  gate_id: string;
  gate_version: string;
  theme_id: string;
  asset_path: string;
  timestamp: string;
  overall_score: number;
  passed: boolean;
  critics: CriticResult[];
}

interface GateResultsDashboardProps {
  result: GateResult;
  onRerun?: () => void;
  onViewStyleframes?: () => void;
}

function getScoreColor(score: number): string {
  if (score >= 0.8) return "var(--signal-success)";
  if (score >= 0.65) return "var(--signal-warning)";
  return "var(--signal-error)";
}

function getScoreClass(score: number): string {
  if (score >= 0.8) return "pass";
  if (score >= 0.65) return "warning";
  return "fail";
}

function formatMetricValue(value: number | string | boolean): string {
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  if (typeof value === "number") {
    if (value >= 0 && value <= 1) {
      return `${Math.round(value * 100)}%`;
    }
    return value.toFixed(2);
  }
  return String(value);
}

function CriticCard({ critic }: { critic: CriticResult }) {
  const scoreClass = getScoreClass(critic.score);

  return (
    <div className="art-critic-card">
      <div className="art-critic-card__header">
        <span className="art-critic-card__name">{critic.name}</span>
        <span className={`art-critic-card__score art-critic-card__score--${scoreClass}`}>
          {Math.round(critic.score * 100)}%
        </span>
      </div>

      <div className="art-critic-card__body">
        {/* Metrics */}
        {Object.entries(critic.metrics).slice(0, 6).map(([key, value]) => (
          <div key={key} className="art-critic-metric">
            <span className="art-critic-metric__label">
              {key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
            </span>
            <span className="art-critic-metric__value">
              {formatMetricValue(value)}
            </span>
          </div>
        ))}

        {/* Violations */}
        {critic.violations.length > 0 && (
          <div className="art-critic-violations">
            {critic.violations.map((v, i) => (
              <div key={i} className="art-critic-violation">
                <span>✗</span>
                <span>{v}</span>
              </div>
            ))}
          </div>
        )}

        {/* Warnings */}
        {critic.warnings.length > 0 && (
          <div className="art-critic-warnings">
            {critic.warnings.map((w, i) => (
              <div key={i} className="art-critic-warning">
                <span>⚠</span>
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function OverallScoreGauge({ score, passed }: { score: number; passed: boolean }) {
  const circumference = 2 * Math.PI * 45;
  const strokeDashoffset = circumference * (1 - score);

  return (
    <div className="art-score-gauge">
      <svg viewBox="0 0 100 100" className="art-score-gauge__svg">
        {/* Background circle */}
        <circle
          cx="50"
          cy="50"
          r="45"
          fill="none"
          stroke="var(--slate)"
          strokeWidth="8"
        />
        {/* Score arc */}
        <circle
          cx="50"
          cy="50"
          r="45"
          fill="none"
          stroke={getScoreColor(score)}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          transform="rotate(-90 50 50)"
          className="art-score-gauge__arc"
        />
      </svg>
      <div className="art-score-gauge__center">
        <span className="art-score-gauge__value">{Math.round(score * 100)}</span>
        <span className="art-score-gauge__label">{passed ? "PASS" : "FAIL"}</span>
      </div>
    </div>
  );
}

export function GateResultsDashboard({
  result,
  onRerun,
  onViewStyleframes,
}: GateResultsDashboardProps) {
  const passedCritics = useMemo(
    () => result.critics.filter((c) => c.passed).length,
    [result.critics]
  );

  const totalViolations = useMemo(
    () => result.critics.reduce((sum, c) => sum + c.violations.length, 0),
    [result.critics]
  );

  const totalWarnings = useMemo(
    () => result.critics.reduce((sum, c) => sum + c.warnings.length, 0),
    [result.critics]
  );

  return (
    <div className="art-gate-dashboard">
      {/* Header */}
      <div className="art-gate-dashboard__header">
        <div className="art-gate-dashboard__title-section">
          <h2 className="art-gate-dashboard__title">
            Gate Results
            <span
              className={`art-gate-score art-gate-score--${result.passed ? "pass" : "fail"}`}
            >
              {result.passed ? "PASSED" : "FAILED"}
            </span>
          </h2>
          <div className="art-gate-dashboard__meta">
            <span>Gate: {result.gate_id} v{result.gate_version}</span>
            <span>Theme: {result.theme_id}</span>
            <span>
              {new Date(result.timestamp).toLocaleString()}
            </span>
          </div>
        </div>

        <div className="art-gate-dashboard__actions">
          {onViewStyleframes && (
            <button
              className="art-btn art-btn--secondary"
              onClick={onViewStyleframes}
            >
              View Styleframes
            </button>
          )}
          {onRerun && (
            <button className="art-btn art-btn--primary" onClick={onRerun}>
              Re-run Gate
            </button>
          )}
        </div>
      </div>

      {/* Summary Row */}
      <div className="art-gate-summary">
        <div className="art-gate-summary__gauge">
          <OverallScoreGauge score={result.overall_score} passed={result.passed} />
        </div>

        <div className="art-gate-summary__stats">
          <div className="art-gate-stat">
            <span className="art-gate-stat__value">{passedCritics}</span>
            <span className="art-gate-stat__label">of {result.critics.length} Critics Passed</span>
          </div>
          <div className="art-gate-stat art-gate-stat--error">
            <span className="art-gate-stat__value">{totalViolations}</span>
            <span className="art-gate-stat__label">Violations</span>
          </div>
          <div className="art-gate-stat art-gate-stat--warning">
            <span className="art-gate-stat__value">{totalWarnings}</span>
            <span className="art-gate-stat__label">Warnings</span>
          </div>
        </div>
      </div>

      {/* Critics Grid */}
      <div className="art-gate-dashboard__content">
        {result.critics.map((critic) => (
          <CriticCard key={critic.name} critic={critic} />
        ))}
      </div>
    </div>
  );
}

/**
 * GateHistoryChart - Shows score trends over multiple runs
 */
interface GateHistoryEntry {
  timestamp: string;
  score: number;
  passed: boolean;
}

interface GateHistoryChartProps {
  history: GateHistoryEntry[];
  threshold?: number;
}

export function GateHistoryChart({
  history,
  threshold = 0.65,
}: GateHistoryChartProps) {
  if (history.length < 2) {
    return null;
  }

  const width = 300;
  const height = 100;
  const padding = 10;
  const chartWidth = width - padding * 2;
  const chartHeight = height - padding * 2;

  const points = history.map((entry, i) => {
    const x = padding + (i / (history.length - 1)) * chartWidth;
    const y = padding + (1 - entry.score) * chartHeight;
    return { x, y, ...entry };
  });

  const pathD = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
    .join(" ");

  const thresholdY = padding + (1 - threshold) * chartHeight;

  return (
    <div className="art-gate-history">
      <h4 className="art-section-title">Score History</h4>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="art-gate-history__chart"
      >
        {/* Threshold line */}
        <line
          x1={padding}
          y1={thresholdY}
          x2={width - padding}
          y2={thresholdY}
          stroke="var(--signal-warning)"
          strokeWidth="1"
          strokeDasharray="4 2"
          opacity="0.5"
        />

        {/* Score line */}
        <path
          d={pathD}
          fill="none"
          stroke="var(--accent-primary)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Points */}
        {points.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r="4"
            fill={p.passed ? "var(--signal-success)" : "var(--signal-error)"}
          />
        ))}
      </svg>
    </div>
  );
}

export default GateResultsDashboard;
