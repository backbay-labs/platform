/**
 * ExemplarDrawer - Slide-out panel for viewing trace details
 *
 * Features:
 * - Slide-out animation from right edge
 * - Exemplar list with toolchain indicators
 * - Collapsible JSON tree viewer for proof.json
 * - Telemetry stream showing tool calls
 * - Keyboard navigation (Escape, Arrow keys)
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ExemplarTraceRef } from "@/types";
import { getExemplarData } from "@/services/swarmService";

// ============================================================================
// Security: JSON Sanitization for Secret Redaction
// ============================================================================

const SENSITIVE_PATTERNS = [
  /key/i,
  /secret/i,
  /token/i,
  /password/i,
  /credential/i,
  /auth/i,
  /api[_-]?key/i,
  /private/i,
  /bearer/i,
];

function sanitizeValue(key: string, value: unknown): unknown {
  // Check if key matches sensitive patterns
  if (SENSITIVE_PATTERNS.some((pattern) => pattern.test(key))) {
    if (typeof value === "string" && value.length > 0) {
      return "[REDACTED]";
    }
  }
  return value;
}

function sanitizeJson(obj: unknown, depth = 0): unknown {
  if (depth > 20) return obj; // Prevent infinite recursion
  if (obj === null || obj === undefined) return obj;
  if (typeof obj !== "object") return obj;

  if (Array.isArray(obj)) {
    return obj.map((item) => sanitizeJson(item, depth + 1));
  }

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    const sanitizedValue = sanitizeValue(key, value);
    result[key] =
      sanitizedValue === "[REDACTED]"
        ? sanitizedValue
        : sanitizeJson(sanitizedValue, depth + 1);
  }
  return result;
}

export interface ExemplarDrawerProps {
  /** Exemplars to display */
  exemplars: ExemplarTraceRef[];
  /** Currently selected exemplar ID */
  selectedExemplarId: string | null;
  /** Callback when an exemplar is selected */
  onExemplarSelect: (exemplarId: string | null) => void;
  /** Project root for artifact loading */
  projectRoot: string;
  /** Whether the drawer is open */
  isOpen: boolean;
  /** Callback when drawer is closed */
  onClose: () => void;
  /** Additional CSS class */
  className?: string;
}

// Label styling with colors and icons
const LABEL_STYLES: Record<string, { color: string; icon: string }> = {
  fastest: { color: "oklch(70% 0.15 160)", icon: "\u26A1" },
  slowest: { color: "oklch(70% 0.15 60)", icon: "\uD83D\uDC22" },
  most_tokens: { color: "oklch(70% 0.15 280)", icon: "\uD83D\uDCCA" },
  failed: { color: "oklch(65% 0.22 25)", icon: "\u2717" },
  success: { color: "oklch(70% 0.15 145)", icon: "\u2713" },
  default: { color: "oklch(70% 0.12 250)", icon: "\u2022" },
};

const TOOLCHAIN_COLORS: Record<string, string> = {
  claude: "var(--agent-claude, #d97706)",
  codex: "var(--agent-codex, #059669)",
  opencode: "var(--agent-opencode, #7c3aed)",
  crush: "var(--agent-crush, #dc2626)",
};

// Extract label type from label string
function getLabelStyle(label: string): { color: string; icon: string } {
  const lowerLabel = label.toLowerCase();
  for (const [key, style] of Object.entries(LABEL_STYLES)) {
    if (lowerLabel.includes(key)) {
      return style;
    }
  }
  return LABEL_STYLES.default;
}

// Tool call structure extracted from proof.json
interface ToolCall {
  tool: string;
  duration?: number;
  status?: "success" | "error";
  input?: unknown;
  output?: unknown;
}

// Extract tool calls from proof data
function extractToolCalls(data: Record<string, unknown>): ToolCall[] {
  const calls: ToolCall[] = [];

  function traverse(obj: unknown, depth = 0): void {
    if (depth > 10 || !obj || typeof obj !== "object") return;

    if (Array.isArray(obj)) {
      for (const item of obj) {
        traverse(item, depth + 1);
      }
      return;
    }

    const record = obj as Record<string, unknown>;

    // Look for tool call patterns
    if (
      typeof record.tool === "string" ||
      typeof record.name === "string" ||
      typeof record.function === "string"
    ) {
      calls.push({
        tool:
          (record.tool as string) ||
          (record.name as string) ||
          (record.function as string),
        duration: typeof record.duration === "number" ? record.duration : undefined,
        status:
          record.status === "error" || record.error
            ? "error"
            : record.status === "success" || record.result
              ? "success"
              : undefined,
        input: record.input || record.arguments || record.params,
        output: record.output || record.result || record.response,
      });
    }

    // Continue traversing
    for (const value of Object.values(record)) {
      traverse(value, depth + 1);
    }
  }

  traverse(data);
  return calls;
}

// ============================================================================
// TraceViewer Component - Collapsible JSON tree
// ============================================================================

interface TraceViewerProps {
  /** Pre-loaded artifact data (already fetched by parent) */
  data: Record<string, unknown>;
  /** Artifact path for display purposes */
  artifactPath: string;
}

function TraceViewer({ data: rawData, artifactPath }: TraceViewerProps) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set(["root"]));

  // Sanitize data to redact sensitive values before rendering
  const data = useMemo(
    () => sanitizeJson(rawData) as Record<string, unknown>,
    [rawData]
  );

  const toggleExpand = useCallback((path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  }, []);

  const expandAll = useCallback(() => {
    if (!data) return;
    const paths = new Set<string>(["root"]);

    function collect(obj: unknown, path: string): void {
      if (!obj || typeof obj !== "object") return;
      if (Array.isArray(obj)) {
        obj.forEach((item, idx) => {
          const childPath = `${path}.${idx}`;
          paths.add(childPath);
          collect(item, childPath);
        });
      } else {
        for (const [key, value] of Object.entries(obj)) {
          const childPath = `${path}.${key}`;
          paths.add(childPath);
          collect(value, childPath);
        }
      }
    }

    collect(data, "root");
    setExpanded(paths);
  }, [data]);

  const collapseAll = useCallback(() => {
    setExpanded(new Set(["root"]));
  }, []);

  // Render a JSON node recursively
  const renderNode = useCallback(
    (key: string, value: unknown, path: string, depth: number): JSX.Element => {
      const isExpanded = expanded.has(path);
      const indent = depth * 16;

      if (value === null) {
        return (
          <div className="trace-viewer__node" style={{ paddingLeft: indent }}>
            <span className="trace-viewer__key">{key}:</span>
            <span className="trace-viewer__value trace-viewer__value--null">null</span>
          </div>
        );
      }

      if (typeof value === "boolean") {
        return (
          <div className="trace-viewer__node" style={{ paddingLeft: indent }}>
            <span className="trace-viewer__key">{key}:</span>
            <span className="trace-viewer__value trace-viewer__value--boolean">
              {value.toString()}
            </span>
          </div>
        );
      }

      if (typeof value === "number") {
        return (
          <div className="trace-viewer__node" style={{ paddingLeft: indent }}>
            <span className="trace-viewer__key">{key}:</span>
            <span className="trace-viewer__value trace-viewer__value--number">{value}</span>
          </div>
        );
      }

      if (typeof value === "string") {
        const displayValue =
          value.length > 120 ? value.slice(0, 120) + "..." : value;
        return (
          <div className="trace-viewer__node" style={{ paddingLeft: indent }}>
            <span className="trace-viewer__key">{key}:</span>
            <span
              className="trace-viewer__value trace-viewer__value--string"
              title={value.length > 120 ? value : undefined}
            >
              "{displayValue}"
            </span>
          </div>
        );
      }

      if (Array.isArray(value)) {
        const isEmpty = value.length === 0;
        return (
          <div className="trace-viewer__node-container">
            <div
              className={`trace-viewer__node trace-viewer__node--expandable ${
                isExpanded ? "trace-viewer__node--expanded" : ""
              }`}
              style={{ paddingLeft: indent }}
              onClick={() => !isEmpty && toggleExpand(path)}
            >
              {!isEmpty && (
                <span className="trace-viewer__toggle">{isExpanded ? "\u25BC" : "\u25B6"}</span>
              )}
              <span className="trace-viewer__key">{key}:</span>
              <span className="trace-viewer__bracket">[</span>
              {!isExpanded && (
                <span className="trace-viewer__preview">
                  {isEmpty ? "" : `${value.length} items`}
                </span>
              )}
              {(!isExpanded || isEmpty) && (
                <span className="trace-viewer__bracket">]</span>
              )}
            </div>
            {isExpanded && !isEmpty && (
              <>
                {value.map((item, idx) =>
                  renderNode(String(idx), item, `${path}.${idx}`, depth + 1)
                )}
                <div
                  className="trace-viewer__node"
                  style={{ paddingLeft: indent }}
                >
                  <span className="trace-viewer__bracket">]</span>
                </div>
              </>
            )}
          </div>
        );
      }

      if (typeof value === "object") {
        const entries = Object.entries(value);
        const isEmpty = entries.length === 0;
        return (
          <div className="trace-viewer__node-container">
            <div
              className={`trace-viewer__node trace-viewer__node--expandable ${
                isExpanded ? "trace-viewer__node--expanded" : ""
              }`}
              style={{ paddingLeft: indent }}
              onClick={() => !isEmpty && toggleExpand(path)}
            >
              {!isEmpty && (
                <span className="trace-viewer__toggle">{isExpanded ? "\u25BC" : "\u25B6"}</span>
              )}
              <span className="trace-viewer__key">{key}:</span>
              <span className="trace-viewer__bracket">{"{"}</span>
              {!isExpanded && (
                <span className="trace-viewer__preview">
                  {isEmpty ? "" : `${entries.length} keys`}
                </span>
              )}
              {(!isExpanded || isEmpty) && (
                <span className="trace-viewer__bracket">{"}"}</span>
              )}
            </div>
            {isExpanded && !isEmpty && (
              <>
                {entries.map(([k, v]) =>
                  renderNode(k, v, `${path}.${k}`, depth + 1)
                )}
                <div
                  className="trace-viewer__node"
                  style={{ paddingLeft: indent }}
                >
                  <span className="trace-viewer__bracket">{"}"}</span>
                </div>
              </>
            )}
          </div>
        );
      }

      return (
        <div className="trace-viewer__node" style={{ paddingLeft: indent }}>
          <span className="trace-viewer__key">{key}:</span>
          <span className="trace-viewer__value">{String(value)}</span>
        </div>
      );
    },
    [expanded, toggleExpand]
  );

  return (
    <div className="trace-viewer">
      <div className="trace-viewer__toolbar">
        <span className="trace-viewer__path" title={artifactPath}>
          {artifactPath.split("/").pop()}
        </span>
        <div className="trace-viewer__actions">
          <button
            className="trace-viewer__action"
            onClick={expandAll}
            title="Expand all"
          >
            +
          </button>
          <button
            className="trace-viewer__action"
            onClick={collapseAll}
            title="Collapse all"
          >
            -
          </button>
        </div>
      </div>
      <div className="trace-viewer__tree">{renderNode("proof", data, "root", 0)}</div>
    </div>
  );
}

// ============================================================================
// TelemetryStream Component - Tool call list
// ============================================================================

interface TelemetryStreamProps {
  data: Record<string, unknown>;
}

function TelemetryStream({ data: rawData }: TelemetryStreamProps) {
  // Sanitize data to redact sensitive values before extracting tool calls
  const data = useMemo(
    () => sanitizeJson(rawData) as Record<string, unknown>,
    [rawData]
  );

  const toolCalls = useMemo(() => extractToolCalls(data), [data]);

  if (toolCalls.length === 0) {
    return (
      <div className="telemetry-stream telemetry-stream--empty">
        <span className="telemetry-stream__empty-text">No tool calls detected</span>
      </div>
    );
  }

  return (
    <div className="telemetry-stream">
      <div className="telemetry-stream__header">
        <h4 className="telemetry-stream__title">Tool Calls</h4>
        <span className="telemetry-stream__count">{toolCalls.length}</span>
      </div>
      <div className="telemetry-stream__list">
        {toolCalls.map((call, i) => (
          <div
            key={i}
            className={`telemetry-item ${
              call.status === "error" ? "telemetry-item--error" : ""
            }`}
          >
            <span
              className={`telemetry-item__status ${
                call.status === "error"
                  ? "telemetry-item__status--error"
                  : call.status === "success"
                    ? "telemetry-item__status--success"
                    : ""
              }`}
            >
              {call.status === "error" ? "\u2717" : call.status === "success" ? "\u2713" : "\u2022"}
            </span>
            <span className="telemetry-item__tool">{call.tool}</span>
            {call.duration !== undefined && (
              <span className="telemetry-item__duration">{call.duration}ms</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// ExemplarDrawer Component
// ============================================================================

export function ExemplarDrawer({
  exemplars,
  selectedExemplarId,
  onExemplarSelect,
  projectRoot,
  isOpen,
  onClose,
  className = "",
}: ExemplarDrawerProps) {
  const [artifactData, setArtifactData] = useState<Record<string, unknown> | null>(
    null
  );
  const [isLoadingArtifact, setIsLoadingArtifact] = useState(false);
  const [activeTab, setActiveTab] = useState<"tree" | "telemetry">("tree");

  // Get selected exemplar
  const selectedExemplar = exemplars.find((e) => e.id === selectedExemplarId);

  // Load artifact data when selection changes
  useEffect(() => {
    if (selectedExemplar?.artifactPath && projectRoot) {
      setIsLoadingArtifact(true);
      getExemplarData({
        projectRoot,
        artifactPath: selectedExemplar.artifactPath,
      })
        .then(setArtifactData)
        .catch(() => setArtifactData(null))
        .finally(() => setIsLoadingArtifact(false));
    } else {
      setArtifactData(null);
    }
  }, [selectedExemplar?.artifactPath, projectRoot]);

  // Navigate to next/previous exemplar
  const handleNavigate = useCallback(
    (direction: "prev" | "next") => {
      if (exemplars.length === 0) return;

      if (!selectedExemplarId) {
        onExemplarSelect(exemplars[0].id);
        return;
      }

      const currentIndex = exemplars.findIndex((e) => e.id === selectedExemplarId);
      let nextIndex: number;

      if (direction === "next") {
        nextIndex = (currentIndex + 1) % exemplars.length;
      } else {
        nextIndex = currentIndex <= 0 ? exemplars.length - 1 : currentIndex - 1;
      }

      onExemplarSelect(exemplars[nextIndex].id);
    },
    [selectedExemplarId, exemplars, onExemplarSelect]
  );

  // Keyboard handling
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        handleNavigate("prev");
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        handleNavigate("next");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, handleNavigate]);

  return (
    <>
      {/* Backdrop */}
      <div
        className={`exemplar-drawer__backdrop ${isOpen ? "exemplar-drawer__backdrop--visible" : ""}`}
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <div
        className={`exemplar-drawer ${isOpen ? "exemplar-drawer--open" : ""} ${className}`}
      >
        {/* Header */}
        <div className="exemplar-drawer__header">
          <div className="exemplar-drawer__header-left">
            <h3 className="exemplar-drawer__title">Exemplar Traces</h3>
            <span className="exemplar-drawer__count">{exemplars.length}</span>
          </div>
          <button
            className="exemplar-drawer__close"
            onClick={onClose}
            title="Close (Esc)"
          >
            <CloseIcon />
          </button>
        </div>

        {/* Exemplar Selector */}
        <div className="exemplar-drawer__selector">
          {exemplars.length === 0 ? (
            <div className="exemplar-drawer__selector-empty">
              <span>No exemplars available</span>
            </div>
          ) : (
            exemplars.map((ex) => {
              const labelStyle = getLabelStyle(ex.label);
              const toolchainColor =
                TOOLCHAIN_COLORS[ex.toolchain] || "var(--swarm-accent)";
              return (
                <button
                  key={ex.id}
                  className={`exemplar-item ${
                    selectedExemplarId === ex.id ? "exemplar-item--selected" : ""
                  }`}
                  onClick={() =>
                    onExemplarSelect(ex.id === selectedExemplarId ? null : ex.id)
                  }
                >
                  <span
                    className="exemplar-item__indicator"
                    style={{ background: toolchainColor }}
                  />
                  <div className="exemplar-item__content">
                    <span className="exemplar-item__label" style={{ color: labelStyle.color }}>
                      <span className="exemplar-item__icon">{labelStyle.icon}</span>
                      {ex.label}
                    </span>
                    <span className="exemplar-item__meta">
                      <span
                        className="exemplar-item__toolchain"
                        data-toolchain={ex.toolchain}
                      >
                        {ex.toolchain}
                      </span>
                      <span className="exemplar-item__issue">{ex.issueId}</span>
                    </span>
                  </div>
                  <ChevronIcon />
                </button>
              );
            })
          )}
        </div>

        {/* Content Area */}
        {selectedExemplar && (
          <div className="exemplar-drawer__content">
            {/* Detail Header with Navigation */}
            <div className="exemplar-drawer__detail-header">
              <span className="exemplar-drawer__detail-label">
                {selectedExemplar.label}
              </span>
              <div className="exemplar-drawer__detail-nav">
                <button
                  className="exemplar-drawer__nav-btn"
                  onClick={() => handleNavigate("prev")}
                  title="Previous (Arrow Up)"
                >
                  <ChevronUpIcon />
                </button>
                <span className="exemplar-drawer__nav-position">
                  {exemplars.findIndex((e) => e.id === selectedExemplarId) + 1}/
                  {exemplars.length}
                </span>
                <button
                  className="exemplar-drawer__nav-btn"
                  onClick={() => handleNavigate("next")}
                  title="Next (Arrow Down)"
                >
                  <ChevronDownIcon />
                </button>
              </div>
            </div>

            {/* Metadata Grid */}
            <div className="exemplar-drawer__detail-grid">
              <div className="exemplar-drawer__detail-row">
                <span className="exemplar-drawer__detail-key">ID</span>
                <span className="exemplar-drawer__detail-value">
                  {selectedExemplar.id.slice(0, 12)}...
                </span>
              </div>
              <div className="exemplar-drawer__detail-row">
                <span className="exemplar-drawer__detail-key">Run ID</span>
                <span className="exemplar-drawer__detail-value">
                  {selectedExemplar.runId.slice(0, 12)}...
                </span>
              </div>
              <div className="exemplar-drawer__detail-row">
                <span className="exemplar-drawer__detail-key">Workcell</span>
                <span className="exemplar-drawer__detail-value">
                  {selectedExemplar.workcellId}
                </span>
              </div>
              <div className="exemplar-drawer__detail-row">
                <span className="exemplar-drawer__detail-key">Toolchain</span>
                <span
                  className="exemplar-drawer__detail-value"
                  style={{ color: TOOLCHAIN_COLORS[selectedExemplar.toolchain] }}
                >
                  {selectedExemplar.toolchain}
                </span>
              </div>
              <div className="exemplar-drawer__detail-row">
                <span className="exemplar-drawer__detail-key">Issue</span>
                <span className="exemplar-drawer__detail-value">
                  {selectedExemplar.issueId}
                </span>
              </div>
            </div>

            {/* Tab Switcher */}
            <div className="exemplar-drawer__tabs">
              <button
                className={`exemplar-drawer__tab ${activeTab === "tree" ? "exemplar-drawer__tab--active" : ""}`}
                onClick={() => setActiveTab("tree")}
              >
                Proof Tree
              </button>
              <button
                className={`exemplar-drawer__tab ${activeTab === "telemetry" ? "exemplar-drawer__tab--active" : ""}`}
                onClick={() => setActiveTab("telemetry")}
              >
                Telemetry
              </button>
            </div>

            {/* Tab Content */}
            <div className="exemplar-drawer__tab-content">
              {isLoadingArtifact ? (
                <div className="exemplar-drawer__loading">
                  <div className="exemplar-drawer__spinner" />
                  <span>Loading...</span>
                </div>
              ) : artifactData ? (
                activeTab === "tree" ? (
                  <TraceViewer
                    data={artifactData}
                    artifactPath={selectedExemplar.artifactPath ?? "proof.json"}
                  />
                ) : (
                  <TelemetryStream data={artifactData} />
                )
              ) : (
                <div className="exemplar-drawer__empty-content">
                  <span>No artifact data available</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Empty Selection State */}
        {!selectedExemplar && exemplars.length > 0 && (
          <div className="exemplar-drawer__empty">
            <span className="exemplar-drawer__empty-icon">~</span>
            <span className="exemplar-drawer__empty-text">
              Select an exemplar to view details
            </span>
            <span className="exemplar-drawer__empty-hint">
              Use Arrow keys to navigate
            </span>
          </div>
        )}
      </div>

      <style>{styles}</style>
    </>
  );
}

// ============================================================================
// Icon Components
// ============================================================================

function CloseIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M4 3l3 3-3 3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChevronUpIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M3 8l3-3 3 3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M3 4l3 3 3-3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ============================================================================
// Styles
// ============================================================================

const styles = `
  /* Backdrop */
  .exemplar-drawer__backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0);
    backdrop-filter: blur(0);
    z-index: 19;
    pointer-events: none;
    transition: background 0.25s ease-out, backdrop-filter 0.25s ease-out;
  }

  .exemplar-drawer__backdrop--visible {
    background: rgba(0, 0, 0, 0.5);
    backdrop-filter: blur(4px);
    pointer-events: auto;
  }

  /* Drawer Panel */
  .exemplar-drawer {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    width: 400px;
    max-width: 90vw;
    background: var(--swarm-bg, #0a0a0f);
    border-left: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.08));
    transform: translateX(100%);
    transition: transform 0.25s ease-out;
    z-index: 20;
    display: flex;
    flex-direction: column;
    box-shadow: -4px 0 24px rgba(0, 0, 0, 0.4);
  }

  .exemplar-drawer--open {
    transform: translateX(0);
  }

  /* Header */
  .exemplar-drawer__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 20px;
    background: var(--swarm-surface, #12121a);
    border-bottom: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.06));
    flex-shrink: 0;
  }

  .exemplar-drawer__header-left {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .exemplar-drawer__title {
    font-size: 14px;
    font-weight: 600;
    color: var(--swarm-text, #e8e8ed);
    margin: 0;
    font-family: 'Geist', 'Inter', system-ui, sans-serif;
  }

  .exemplar-drawer__count {
    padding: 2px 8px;
    background: var(--swarm-accent, #7c5cff);
    color: white;
    font-size: 11px;
    font-weight: 600;
    font-family: 'JetBrains Mono', monospace;
    border-radius: 10px;
  }

  .exemplar-drawer__close {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    background: transparent;
    border: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.06));
    border-radius: 6px;
    color: var(--swarm-text-muted, #8b8b9e);
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .exemplar-drawer__close:hover {
    color: var(--swarm-text, #e8e8ed);
    border-color: var(--swarm-accent, #7c5cff);
    background: rgba(124, 92, 255, 0.1);
  }

  /* Selector */
  .exemplar-drawer__selector {
    padding: 12px;
    border-bottom: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.06));
    max-height: 200px;
    overflow-y: auto;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .exemplar-drawer__selector-empty {
    padding: 20px;
    text-align: center;
    color: var(--swarm-text-muted, #8b8b9e);
    font-size: 12px;
  }

  /* Exemplar Item */
  .exemplar-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    background: var(--swarm-surface, #12121a);
    border: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.06));
    border-radius: 8px;
    cursor: pointer;
    transition: all 0.15s ease;
    text-align: left;
    width: 100%;
  }

  .exemplar-item:hover {
    border-color: var(--swarm-accent, #7c5cff);
    background: rgba(124, 92, 255, 0.05);
  }

  .exemplar-item--selected {
    border-color: var(--swarm-accent, #7c5cff);
    background: rgba(124, 92, 255, 0.12);
    box-shadow: 0 0 0 1px var(--swarm-accent, #7c5cff) inset;
  }

  .exemplar-item__indicator {
    width: 4px;
    height: 32px;
    border-radius: 2px;
    flex-shrink: 0;
  }

  .exemplar-item__content {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .exemplar-item__label {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .exemplar-item__icon {
    font-size: 11px;
    flex-shrink: 0;
  }

  .exemplar-item__meta {
    display: flex;
    gap: 8px;
    font-size: 10px;
  }

  .exemplar-item__toolchain {
    color: var(--swarm-text-muted, #8b8b9e);
    text-transform: capitalize;
  }

  .exemplar-item__issue {
    font-family: 'JetBrains Mono', monospace;
    color: var(--swarm-text-muted, #8b8b9e);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .exemplar-item svg {
    flex-shrink: 0;
    color: var(--swarm-text-muted, #8b8b9e);
    transition: transform 0.15s ease;
  }

  .exemplar-item--selected svg {
    transform: rotate(90deg);
    color: var(--swarm-accent, #7c5cff);
  }

  /* Content Area */
  .exemplar-drawer__content {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .exemplar-drawer__detail-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px;
    background: var(--swarm-surface, #12121a);
    border-bottom: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.06));
  }

  .exemplar-drawer__detail-label {
    font-size: 13px;
    font-weight: 600;
    color: var(--swarm-text, #e8e8ed);
  }

  .exemplar-drawer__detail-nav {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .exemplar-drawer__nav-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    background: var(--swarm-bg, #0a0a0f);
    border: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.06));
    border-radius: 4px;
    color: var(--swarm-text-muted, #8b8b9e);
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .exemplar-drawer__nav-btn:hover {
    color: var(--swarm-text, #e8e8ed);
    border-color: var(--swarm-accent, #7c5cff);
  }

  .exemplar-drawer__nav-position {
    font-size: 11px;
    font-family: 'JetBrains Mono', monospace;
    color: var(--swarm-text-muted, #8b8b9e);
    min-width: 32px;
    text-align: center;
  }

  /* Detail Grid */
  .exemplar-drawer__detail-grid {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 4px 12px;
    padding: 12px 16px;
    background: var(--swarm-surface, #12121a);
    margin: 12px;
    border-radius: 8px;
    border: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.06));
  }

  .exemplar-drawer__detail-row {
    display: contents;
  }

  .exemplar-drawer__detail-key {
    font-size: 10px;
    color: var(--swarm-text-muted, #8b8b9e);
    text-transform: uppercase;
    letter-spacing: 0.05em;
    padding: 4px 0;
  }

  .exemplar-drawer__detail-value {
    font-size: 11px;
    font-family: 'JetBrains Mono', monospace;
    color: var(--swarm-text, #e8e8ed);
    padding: 4px 0;
    word-break: break-all;
  }

  /* Tabs */
  .exemplar-drawer__tabs {
    display: flex;
    padding: 0 12px;
    gap: 4px;
    border-bottom: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.06));
  }

  .exemplar-drawer__tab {
    padding: 10px 16px;
    background: transparent;
    border: none;
    border-bottom: 2px solid transparent;
    color: var(--swarm-text-muted, #8b8b9e);
    font-size: 11px;
    font-weight: 500;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .exemplar-drawer__tab:hover {
    color: var(--swarm-text, #e8e8ed);
  }

  .exemplar-drawer__tab--active {
    color: var(--swarm-accent, #7c5cff);
    border-bottom-color: var(--swarm-accent, #7c5cff);
  }

  /* Tab Content */
  .exemplar-drawer__tab-content {
    flex: 1;
    overflow: auto;
    padding: 12px;
  }

  .exemplar-drawer__loading,
  .exemplar-drawer__empty-content {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 32px;
    color: var(--swarm-text-muted, #8b8b9e);
    font-size: 12px;
  }

  .exemplar-drawer__spinner {
    width: 24px;
    height: 24px;
    border: 2px solid var(--swarm-border, rgba(255, 255, 255, 0.1));
    border-top-color: var(--swarm-accent, #7c5cff);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  /* Empty State */
  .exemplar-drawer__empty {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 32px;
  }

  .exemplar-drawer__empty-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 48px;
    height: 48px;
    background: var(--swarm-surface, #12121a);
    border: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.06));
    border-radius: 12px;
    color: var(--swarm-text-muted, #8b8b9e);
    font-size: 24px;
    font-family: 'JetBrains Mono', monospace;
  }

  .exemplar-drawer__empty-text {
    font-size: 12px;
    color: var(--swarm-text-muted, #8b8b9e);
    text-align: center;
  }

  .exemplar-drawer__empty-hint {
    font-size: 10px;
    color: var(--swarm-text-muted, #6b6b7e);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  /* ========================================
   * TraceViewer Styles
   * ======================================== */

  .trace-viewer {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: var(--swarm-surface, #12121a);
    border: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.06));
    border-radius: 8px;
    overflow: hidden;
  }

  .trace-viewer--loading,
  .trace-viewer--error,
  .trace-viewer--empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 32px;
    color: var(--swarm-text-muted, #8b8b9e);
    font-size: 12px;
  }

  .trace-viewer--error {
    color: oklch(65% 0.22 25);
  }

  .trace-viewer__error-icon {
    font-size: 24px;
  }

  .trace-viewer__spinner {
    width: 20px;
    height: 20px;
    border: 2px solid var(--swarm-border, rgba(255, 255, 255, 0.1));
    border-top-color: var(--swarm-accent, #7c5cff);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  .trace-viewer__toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    background: var(--swarm-bg, #0a0a0f);
    border-bottom: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.06));
  }

  .trace-viewer__path {
    font-size: 10px;
    font-family: 'JetBrains Mono', monospace;
    color: var(--swarm-text-muted, #8b8b9e);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .trace-viewer__actions {
    display: flex;
    gap: 4px;
  }

  .trace-viewer__action {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    background: transparent;
    border: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.06));
    border-radius: 4px;
    color: var(--swarm-text-muted, #8b8b9e);
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .trace-viewer__action:hover {
    color: var(--swarm-text, #e8e8ed);
    border-color: var(--swarm-accent, #7c5cff);
  }

  .trace-viewer__tree {
    flex: 1;
    overflow: auto;
    padding: 8px 4px;
    font-family: 'JetBrains Mono', monospace;
    font-size: 11px;
    line-height: 1.6;
  }

  .trace-viewer__node-container {
    display: flex;
    flex-direction: column;
  }

  .trace-viewer__node {
    display: flex;
    align-items: baseline;
    gap: 4px;
    padding: 1px 8px;
    min-height: 20px;
  }

  .trace-viewer__node--expandable {
    cursor: pointer;
    border-radius: 3px;
    transition: background 0.1s ease;
  }

  .trace-viewer__node--expandable:hover {
    background: rgba(124, 92, 255, 0.08);
  }

  .trace-viewer__toggle {
    flex-shrink: 0;
    width: 12px;
    font-size: 8px;
    color: var(--swarm-text-muted, #8b8b9e);
    transition: transform 0.15s ease;
  }

  .trace-viewer__key {
    color: oklch(70% 0.12 220);
    flex-shrink: 0;
  }

  .trace-viewer__bracket {
    color: var(--swarm-text-muted, #8b8b9e);
  }

  .trace-viewer__preview {
    color: var(--swarm-text-muted, #6b6b7e);
    font-size: 10px;
    margin-left: 4px;
  }

  .trace-viewer__value {
    color: var(--swarm-text, #e8e8ed);
    word-break: break-word;
  }

  .trace-viewer__value--string {
    color: oklch(70% 0.15 145);
  }

  .trace-viewer__value--number {
    color: oklch(70% 0.15 280);
  }

  .trace-viewer__value--boolean {
    color: oklch(70% 0.15 60);
  }

  .trace-viewer__value--null {
    color: oklch(60% 0.08 250);
    font-style: italic;
  }

  /* ========================================
   * TelemetryStream Styles
   * ======================================== */

  .telemetry-stream {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: var(--swarm-surface, #12121a);
    border: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.06));
    border-radius: 8px;
    overflow: hidden;
  }

  .telemetry-stream--empty {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 32px;
  }

  .telemetry-stream__empty-text {
    color: var(--swarm-text-muted, #8b8b9e);
    font-size: 12px;
  }

  .telemetry-stream__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 12px;
    background: var(--swarm-bg, #0a0a0f);
    border-bottom: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.06));
  }

  .telemetry-stream__title {
    font-size: 11px;
    font-weight: 600;
    color: var(--swarm-text, #e8e8ed);
    margin: 0;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .telemetry-stream__count {
    padding: 2px 6px;
    background: rgba(124, 92, 255, 0.2);
    color: var(--swarm-accent, #7c5cff);
    font-size: 10px;
    font-family: 'JetBrains Mono', monospace;
    border-radius: 8px;
  }

  .telemetry-stream__list {
    flex: 1;
    overflow-y: auto;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .telemetry-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    background: var(--swarm-bg, #0a0a0f);
    border: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.06));
    border-radius: 6px;
    transition: border-color 0.15s ease;
  }

  .telemetry-item:hover {
    border-color: rgba(255, 255, 255, 0.12);
  }

  .telemetry-item--error {
    border-color: rgba(220, 38, 38, 0.3);
    background: rgba(220, 38, 38, 0.05);
  }

  .telemetry-item__status {
    flex-shrink: 0;
    width: 16px;
    height: 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    color: var(--swarm-text-muted, #8b8b9e);
  }

  .telemetry-item__status--success {
    color: oklch(70% 0.15 145);
  }

  .telemetry-item__status--error {
    color: oklch(65% 0.22 25);
  }

  .telemetry-item__tool {
    flex: 1;
    font-size: 11px;
    font-family: 'JetBrains Mono', monospace;
    color: var(--swarm-text, #e8e8ed);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .telemetry-item__duration {
    flex-shrink: 0;
    font-size: 10px;
    font-family: 'JetBrains Mono', monospace;
    color: var(--swarm-text-muted, #8b8b9e);
    padding: 2px 6px;
    background: rgba(255, 255, 255, 0.05);
    border-radius: 4px;
  }
`;

export default ExemplarDrawer;
