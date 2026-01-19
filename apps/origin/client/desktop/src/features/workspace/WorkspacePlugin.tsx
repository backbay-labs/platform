/**
 * WorkspacePlugin
 *
 * Desktop shell plugin that renders agent-composed workspaces.
 * Integrates with the kernel to receive and display WorkspaceSpecs.
 */

import React, { useState, useCallback, useEffect } from "react";
import {
  WorkspaceRenderer,
  validateWorkspace,
  type WorkspaceSpec,
} from "@backbay/bb-ui";

interface WorkspacePluginProps {
  /** Initial workspace spec (optional) */
  initialSpec?: WorkspaceSpec;
  /** Callback when user interacts with workspace */
  onEvent?: (event: string, payload?: unknown) => void;
  /** Callback to request spec update from agent */
  onRequestUpdate?: () => void;
}

/**
 * Default empty workspace for when no spec is provided
 */
const defaultEmptyWorkspace: WorkspaceSpec = {
  id: "empty-workspace",
  name: "Empty Workspace",
  description: "No workspace loaded. Waiting for agent composition.",
  layout: {
    type: "panel",
    component: "glass-panel",
    props: {
      variant: "light",
      padding: "lg",
    },
    children: [
      {
        type: "panel",
        component: "typing-animation",
        props: {
          text: "Awaiting workspace specification from agent...",
          speed: 50,
          cursor: true,
        },
      },
    ],
  },
  theme: {
    background: "transparent",
  },
};

/**
 * Error display workspace
 */
function createErrorWorkspace(errors: string[]): WorkspaceSpec {
  return {
    id: "error-workspace",
    name: "Validation Error",
    layout: {
      type: "stack",
      direction: "vertical",
      gap: 16,
      children: [
        {
          type: "panel",
          component: "glitch-text",
          props: {
            text: "WORKSPACE VALIDATION FAILED",
            intensity: "medium",
          },
        },
        {
          type: "panel",
          component: "glass-panel",
          props: {
            variant: "light",
            padding: "md",
          },
          children: errors.map((error, _i) => ({
            type: "panel" as const,
            component: "text",
            props: {
              children: `• ${error}`,
              style: { color: "#ff4444", fontFamily: "monospace" },
            },
          })),
        },
      ],
    },
    theme: {
      borderColor: "#ff4444",
    },
  };
}

export function WorkspacePlugin({
  initialSpec,
  onEvent,
  onRequestUpdate: _onRequestUpdate,
}: WorkspacePluginProps) {
  const [spec, setSpec] = useState<WorkspaceSpec>(
    initialSpec || defaultEmptyWorkspace
  );
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  // Validate and set new spec
  const updateSpec = useCallback((newSpec: WorkspaceSpec) => {
    const result = validateWorkspace(newSpec);

    if (result.valid) {
      setSpec(newSpec);
      setValidationErrors([]);
    } else {
      setValidationErrors(result.errors.map((err: { path: string; message: string }) => `${err.path}: ${err.message}`));
      // Still set the spec but show errors
      setSpec(createErrorWorkspace(result.errors.map((err: { message: string }) => err.message)));
    }
  }, []);

  // Handle events from workspace
  const handleEvent = useCallback(
    (event: string, payload?: unknown) => {
      console.log("[WorkspacePlugin] Event:", event, payload);
      onEvent?.(event, payload);
    },
    [onEvent]
  );

  // Listen for spec updates from kernel
  useEffect(() => {
    if (initialSpec) {
      updateSpec(initialSpec);
    }
  }, [initialSpec, updateSpec]);

  return (
    <div className="workspace-plugin" style={{ width: "100%", height: "100%" }}>
      <WorkspaceRenderer
        spec={validationErrors.length > 0 ? createErrorWorkspace(validationErrors) : spec}
        onEvent={handleEvent}
        surface="desktop"
      />
    </div>
  );
}

/**
 * Hook for managing workspace state in a component
 */
export function useWorkspaceSpec(initialSpec?: WorkspaceSpec) {
  const [spec, setSpec] = useState<WorkspaceSpec | null>(initialSpec || null);
  const [isValid, setIsValid] = useState(true);
  const [errors, setErrors] = useState<string[]>([]);

  const updateSpec = useCallback((newSpec: WorkspaceSpec) => {
    const result = validateWorkspace(newSpec);
    setIsValid(result.valid);
    setErrors(result.errors.map((err: { message: string }) => err.message));
    setSpec(newSpec);
  }, []);

  const clearSpec = useCallback(() => {
    setSpec(null);
    setIsValid(true);
    setErrors([]);
  }, []);

  return {
    spec,
    isValid,
    errors,
    updateSpec,
    clearSpec,
  };
}

export default WorkspacePlugin;
