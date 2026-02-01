/**
 * WorkcellDetailPage - Detailed view of a single workcell
 *
 * Shows workcell status, logs, terminal output, and controls.
 * Accessed by clicking a workcell tab in the ModeRail.
 */
import React, { useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useKernel } from "@/context/KernelContext";
import { toWorkcellInfo } from "@/types/kernel";
import "./workcell-detail-page.css";

// Agent metadata
const AGENT_META: Record<string, { name: string; code: string; hue: number }> = {
  claude: { name: "Claude", code: "CL", hue: 25 },
  codex: { name: "Codex", code: "CX", hue: 145 },
  opencode: { name: "OpenCode", code: "OC", hue: 220 },
  crush: { name: "Crush", code: "CR", hue: 300 },
};

function getAgentType(toolchain: string | null | undefined): string {
  if (!toolchain) return "unknown";
  const tc = toolchain.toLowerCase();
  if (tc.includes("claude")) return "claude";
  if (tc.includes("codex")) return "codex";
  if (tc.includes("opencode")) return "opencode";
  if (tc.includes("crush")) return "crush";
  return "unknown";
}

export function WorkcellDetailPage() {
  const { workcellId } = useParams<{ workcellId: string }>();
  const navigate = useNavigate();
  const { workcells, snapshot, events } = useKernel();

  const workcell = useMemo(() => {
    const found = workcells?.find((w) => w.id === workcellId);
    return found ? toWorkcellInfo(found) : null;
  }, [workcells, workcellId]);

  const issue = useMemo(() => {
    if (!workcell?.issueId || !snapshot?.issues) return null;
    return snapshot.issues.find((i) => i.id === workcell.issueId) ?? null;
  }, [workcell, snapshot]);

  const gateEvent = useMemo(() => {
    if (!workcell) return null;
    const sourceEvents = events?.length ? events : snapshot?.events ?? [];
    const gateEvents = sourceEvents.filter(
      (event) =>
        event?.workcellId === workcell.id &&
        (event.type === "gates.passed" || event.type === "gates.failed")
    );
    if (!gateEvents.length) return null;
    const parseTs = (value?: string | null) => {
      if (!value) return 0;
      const parsed = Date.parse(value);
      return Number.isFinite(parsed) ? parsed : 0;
    };
    return gateEvents.reduce((latest, event) => {
      if (!latest) return event;
      const latestTs = parseTs(latest.timestamp);
      const nextTs = parseTs(event.timestamp);
      if (nextTs === 0 && latestTs === 0) return event;
      return nextTs >= latestTs ? event : latest;
    });
  }, [events, snapshot, workcell]);

  const gateSummary = (gateEvent?.data as { gate_summary?: Record<string, unknown> })?.gate_summary;
  const gateStatus =
    gateEvent?.type === "gates.passed" ? "passed" : gateEvent?.type === "gates.failed" ? "failed" : "pending";
  const gateTotals = {
    total: Number(gateSummary?.total ?? 0),
    passed: Number(gateSummary?.passed ?? 0),
    failed: Number(gateSummary?.failed ?? 0),
    blockingFailed: Number(gateSummary?.blocking_failed ?? 0),
    informationalFailed: Number(gateSummary?.informational_failed ?? 0),
    durationMs: Number(gateSummary?.duration_ms ?? 0),
  };
  const blockingFailures = Array.isArray(gateSummary?.failed_blocking)
    ? (gateSummary?.failed_blocking as string[])
    : [];
  const informationalFailures = Array.isArray(gateSummary?.failed_informational)
    ? (gateSummary?.failed_informational as string[])
    : [];

  const agentType = getAgentType(workcell?.toolchain);
  const agentMeta = AGENT_META[agentType] ?? { name: "Unknown", code: "??", hue: 0 };

  if (!workcell) {
    return (
      <div className="workcell-detail-page workcell-detail-page--not-found">
        <div className="workcell-detail-page__empty">
          <h2>Workcell Not Found</h2>
          <p>The workcell "{workcellId}" could not be found.</p>
          <button
            type="button"
            className="workcell-detail-page__back-btn"
            onClick={() => navigate("/realm")}
          >
            Back to Realm
          </button>
        </div>
      </div>
    );
  }

  const isRunning = workcell.state === "running";
  const isComplete = workcell.state === "complete" || workcell.state === "done";
  const isFailed = workcell.state === "failed" || workcell.state === "error";
  const progress = workcell.progress ?? (isComplete ? 100 : isRunning ? 65 : isFailed ? 100 : 0);

  return (
    <div
      className="workcell-detail-page"
      style={{ "--agent-hue": agentMeta.hue } as React.CSSProperties}
    >
      {/* Header */}
      <header className="workcell-detail-page__header">
        <button
          type="button"
          className="workcell-detail-page__back"
          onClick={() => navigate(-1)}
          aria-label="Go back"
        >
          &#8592;
        </button>

        <div className={`workcell-detail-page__avatar workcell-detail-page__avatar--${agentType}`}>
          {agentMeta.code}
        </div>

        <div className="workcell-detail-page__title-group">
          <h1 className="workcell-detail-page__title">{workcell.id}</h1>
          <span className={`workcell-detail-page__status workcell-detail-page__status--${workcell.state}`}>
            {workcell.state}
          </span>
        </div>

        <div className="workcell-detail-page__actions">
          {isRunning && (
            <button type="button" className="workcell-detail-page__action workcell-detail-page__action--danger">
              Cancel
            </button>
          )}
          <button type="button" className="workcell-detail-page__action">
            Open Terminal
          </button>
        </div>
      </header>

      {/* Progress */}
      {workcell.state !== "idle" && (
        <div className="workcell-detail-page__progress-bar">
          <div
            className={`workcell-detail-page__progress-fill workcell-detail-page__progress-fill--${workcell.state}`}
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {/* Main content */}
      <main className="workcell-detail-page__main">
        {/* Info panel */}
        <section className="workcell-detail-page__section">
          <h2 className="workcell-detail-page__section-title">Details</h2>
          <div className="workcell-detail-page__info-grid">
            <div className="workcell-detail-page__info-item">
              <span className="workcell-detail-page__info-label">Agent</span>
              <span className="workcell-detail-page__info-value">{agentMeta.name}</span>
            </div>
            <div className="workcell-detail-page__info-item">
              <span className="workcell-detail-page__info-label">Toolchain</span>
              <span className="workcell-detail-page__info-value">{workcell.toolchain ?? "N/A"}</span>
            </div>
            {workcell.issueId && (
              <div className="workcell-detail-page__info-item">
                <span className="workcell-detail-page__info-label">Issue</span>
                <span className="workcell-detail-page__info-value">#{workcell.issueId}</span>
              </div>
            )}
            {workcell.speculateTag && (
              <div className="workcell-detail-page__info-item">
                <span className="workcell-detail-page__info-label">Speculate Tag</span>
                <span className="workcell-detail-page__info-value">{workcell.speculateTag}</span>
              </div>
            )}
            {workcell.path && (
              <div className="workcell-detail-page__info-item workcell-detail-page__info-item--full">
                <span className="workcell-detail-page__info-label">Path</span>
                <span className="workcell-detail-page__info-value workcell-detail-page__info-value--mono">
                  {workcell.path}
                </span>
              </div>
            )}
          </div>
        </section>

        <section className="workcell-detail-page__section">
          <h2 className="workcell-detail-page__section-title">Gates</h2>
          <div className="workcell-detail-page__gate-card">
            <div className="workcell-detail-page__gate-header">
              <span className={`workcell-detail-page__gate-status workcell-detail-page__gate-status--${gateStatus}`}>
                {gateStatus}
              </span>
              {gateSummary ? (
                <span className="workcell-detail-page__gate-score">
                  {gateTotals.passed}/{gateTotals.total} passed
                </span>
              ) : (
                <span className="workcell-detail-page__gate-score">No gate summary yet</span>
              )}
            </div>
            {gateSummary && (
              <>
                <div className="workcell-detail-page__gate-metrics">
                  <div>
                    <span>Failed</span>
                    <strong>{gateTotals.failed}</strong>
                  </div>
                  <div>
                    <span>Blocking</span>
                    <strong>{gateTotals.blockingFailed}</strong>
                  </div>
                  <div>
                    <span>Info</span>
                    <strong>{gateTotals.informationalFailed}</strong>
                  </div>
                  <div>
                    <span>Duration</span>
                    <strong>{Math.round(gateTotals.durationMs / 1000)}s</strong>
                  </div>
                </div>
                {(blockingFailures.length > 0 || informationalFailures.length > 0) && (
                  <div className="workcell-detail-page__gate-failures">
                    {blockingFailures.length > 0 && (
                      <div>
                        <span>Blocking failures</span>
                        <p>{blockingFailures.slice(0, 3).join(", ")}</p>
                      </div>
                    )}
                    {informationalFailures.length > 0 && (
                      <div>
                        <span>Informational failures</span>
                        <p>{informationalFailures.slice(0, 3).join(", ")}</p>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {/* Issue details if available */}
        {issue && (
          <section className="workcell-detail-page__section">
            <h2 className="workcell-detail-page__section-title">Issue</h2>
            <div className="workcell-detail-page__issue-card">
              <h3 className="workcell-detail-page__issue-title">{issue.title}</h3>
              {issue.description && (
                <p className="workcell-detail-page__issue-desc">{issue.description}</p>
              )}
              {issue.tags && issue.tags.length > 0 && (
                <div className="workcell-detail-page__issue-tags">
                  {issue.tags.map((tag) => (
                    <span key={tag} className="workcell-detail-page__issue-tag">
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Output/Logs placeholder */}
        <section className="workcell-detail-page__section workcell-detail-page__section--grow">
          <h2 className="workcell-detail-page__section-title">Output</h2>
          <div className="workcell-detail-page__output">
            <div className="workcell-detail-page__output-placeholder">
              {isRunning ? (
                <>
                  <div className="workcell-detail-page__spinner" />
                  <span>Awaiting output...</span>
                </>
              ) : workcell.state === "idle" ? (
                <span>No output - workcell is idle</span>
              ) : (
                <span>Output will appear here</span>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

export default WorkcellDetailPage;
