/**
 * AgentWorkspaceView
 *
 * Integrated view that connects AG-UI streaming to WorkspaceRenderer.
 * This provides a complete agent-driven UI composition experience.
 *
 * Features:
 * - Consumes AG-UI SSE events from agent backend
 * - Renders workspace specs via WorkspaceRenderer
 * - Displays agent narrative (streaming text)
 * - Shows step progress during composition
 * - Handles loading, error, and empty states
 */

import React, { useEffect } from "react";
import {
  WorkspaceRenderer,
  validateWorkspace,
  initializeComponentBindings,
} from "@oos/ag-ui-ext";
import {
  useAgUiStream,
  type StreamStatus,
  type WorkspaceSpec,
} from "../../hooks/useAgUiStream";

// Initialize component bindings on module load
let bindingsInitialized = false;
function ensureBindingsInitialized() {
  if (!bindingsInitialized) {
    initializeComponentBindings();
    bindingsInitialized = true;
  }
}

interface AgentWorkspaceViewProps {
  /** SSE stream URL for agent events */
  streamUrl: string | null;
  /** Whether streaming is enabled */
  enabled?: boolean;
  /** Callback when workspace changes */
  onWorkspaceChange?: (workspace: WorkspaceSpec | null) => void;
  /** Callback on stream events */
  onEvent?: (event: string, payload?: unknown) => void;
  /** Custom loading component */
  loadingComponent?: React.ReactNode;
  /** Custom error component */
  errorComponent?: (error: string) => React.ReactNode;
  /** Show narrative panel */
  showNarrative?: boolean;
  /** Show step progress */
  showProgress?: boolean;
  /** Surface type for rendering */
  surface?: "desktop" | "web" | "mobile";
}

/**
 * Status indicator component
 */
function StatusIndicator({ status }: { status: StreamStatus }) {
  const statusColors: Record<StreamStatus, string> = {
    idle: "var(--color-muted)",
    connecting: "var(--color-warning)",
    connected: "var(--color-success)",
    error: "var(--color-error)",
    closed: "var(--color-muted)",
  };

  const statusLabels: Record<StreamStatus, string> = {
    idle: "Idle",
    connecting: "Connecting...",
    connected: "Connected",
    error: "Error",
    closed: "Closed",
  };

  return (
    <div className="agent-workspace-status" style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <span
        style={{
          width: 8,
          height: 8,
          borderRadius: "50%",
          backgroundColor: statusColors[status],
          animation: status === "connecting" ? "pulse 1.5s infinite" : undefined,
        }}
      />
      <span style={{ fontSize: 12, color: "var(--color-muted-foreground)" }}>
        {statusLabels[status]}
      </span>
    </div>
  );
}

/**
 * Step progress component
 */
function StepProgress({
  stepId,
  stepTitle,
}: {
  stepId: string | null;
  stepTitle: string | null;
}) {
  if (!stepId) return null;

  return (
    <div
      className="agent-workspace-step"
      style={{
        padding: "8px 12px",
        background: "var(--color-accent-subtle)",
        borderRadius: 6,
        fontSize: 13,
        display: "flex",
        alignItems: "center",
        gap: 8,
      }}
    >
      <span className="step-spinner" style={{ width: 14, height: 14 }}>
        ⏳
      </span>
      <span>{stepTitle || stepId}</span>
    </div>
  );
}

/**
 * Narrative panel component
 */
function NarrativePanel({ narrative }: { narrative: string }) {
  if (!narrative) return null;

  return (
    <div
      className="agent-workspace-narrative"
      style={{
        padding: 16,
        background: "var(--color-surface)",
        borderRadius: 8,
        marginBottom: 16,
        maxHeight: 200,
        overflow: "auto",
        fontFamily: "var(--font-mono)",
        fontSize: 13,
        lineHeight: 1.6,
        whiteSpace: "pre-wrap",
      }}
    >
      {narrative}
    </div>
  );
}

/**
 * Default loading component
 */
function DefaultLoading() {
  return (
    <div
      className="agent-workspace-loading"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        height: "100%",
        gap: 16,
        color: "var(--color-muted-foreground)",
      }}
    >
      <div className="loading-spinner" style={{ fontSize: 32 }}>
        ⚡
      </div>
      <div>Connecting to agent...</div>
    </div>
  );
}

/**
 * Default error component
 */
function DefaultError({ error }: { error: string }) {
  return (
    <div
      className="agent-workspace-error"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        height: "100%",
        gap: 16,
        color: "var(--color-error)",
      }}
    >
      <div style={{ fontSize: 32 }}>⚠️</div>
      <div>{error}</div>
    </div>
  );
}

/**
 * Empty workspace placeholder
 */
function EmptyWorkspace() {
  return (
    <div
      className="agent-workspace-empty"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        height: "100%",
        gap: 16,
        color: "var(--color-muted-foreground)",
      }}
    >
      <div style={{ fontSize: 48, opacity: 0.5 }}>🎨</div>
      <div style={{ textAlign: "center" }}>
        <div style={{ fontWeight: 500 }}>Waiting for workspace composition</div>
        <div style={{ fontSize: 13, marginTop: 4 }}>
          The agent will compose a workspace for this context
        </div>
      </div>
    </div>
  );
}

/**
 * AgentWorkspaceView component
 */
export function AgentWorkspaceView({
  streamUrl,
  enabled = true,
  onWorkspaceChange,
  onEvent,
  loadingComponent,
  errorComponent,
  showNarrative = true,
  showProgress = true,
  surface = "desktop",
}: AgentWorkspaceViewProps) {
  // Ensure component bindings are initialized
  useEffect(() => {
    ensureBindingsInitialized();
  }, []);

  // Connect to AG-UI stream
  const {
    status,
    workspace,
    narrative,
    currentStepId,
    currentStepTitle,
    isFinished,
    error,
  } = useAgUiStream(streamUrl, { enabled });

  // Notify parent of workspace changes
  useEffect(() => {
    onWorkspaceChange?.(workspace);
  }, [workspace, onWorkspaceChange]);

  // Validate workspace
  const validationResult = workspace ? validateWorkspace(workspace) : null;
  const hasValidationErrors = validationResult && !validationResult.valid;

  // Handle workspace events
  const handleEvent = (event: string, payload?: unknown) => {
    console.log("[AgentWorkspaceView] Event:", event, payload);
    onEvent?.(event, payload);
  };

  // Render states
  if (status === "connecting" && !workspace) {
    return (
      <div className="agent-workspace-view" style={{ width: "100%", height: "100%" }}>
        {loadingComponent || <DefaultLoading />}
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="agent-workspace-view" style={{ width: "100%", height: "100%" }}>
        {errorComponent ? errorComponent(error || "Connection error") : <DefaultError error={error || "Connection error"} />}
      </div>
    );
  }

  return (
    <div
      className="agent-workspace-view"
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
      }}
    >
      {/* Header with status and progress */}
      <div
        className="agent-workspace-header"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 12px",
          borderBottom: "1px solid var(--color-border)",
          flexShrink: 0,
        }}
      >
        <StatusIndicator status={status} />
        {showProgress && <StepProgress stepId={currentStepId} stepTitle={currentStepTitle} />}
        {isFinished && (
          <span style={{ fontSize: 12, color: "var(--color-success)" }}>
            ✓ Composition complete
          </span>
        )}
      </div>

      {/* Narrative panel */}
      {showNarrative && narrative && (
        <div style={{ padding: "12px 12px 0" }}>
          <NarrativePanel narrative={narrative} />
        </div>
      )}

      {/* Main workspace area */}
      <div
        className="agent-workspace-content"
        style={{
          flex: 1,
          overflow: "auto",
          position: "relative",
        }}
      >
        {hasValidationErrors ? (
          <div
            style={{
              padding: 16,
              background: "var(--color-error-subtle)",
              borderRadius: 8,
              margin: 12,
            }}
          >
            <div style={{ fontWeight: 600, color: "var(--color-error)", marginBottom: 8 }}>
              Workspace Validation Errors
            </div>
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              {validationResult?.errors.map((err, i) => (
                <li key={i} style={{ fontSize: 13 }}>
                  {err.path}: {err.message}
                </li>
              ))}
            </ul>
          </div>
        ) : workspace ? (
          <WorkspaceRenderer
            spec={workspace}
            onEvent={handleEvent}
            surface={surface}
          />
        ) : (
          <EmptyWorkspace />
        )}
      </div>
    </div>
  );
}

export default AgentWorkspaceView;
