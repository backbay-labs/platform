/**
 * AG-UI Workspace System
 *
 * Provides the protocol and runtime for agent-composed UI.
 *
 * @example
 * ```tsx
 * import { WorkspaceRenderer, validateWorkspace } from "@oos/ag-ui-ext/workspace";
 *
 * // Validate a spec from an agent
 * const result = validateWorkspace(agentSpec);
 * if (!result.valid) {
 *   console.error(result.errors);
 * }
 *
 * // Render the workspace
 * <WorkspaceRenderer
 *   spec={agentSpec}
 *   onEvent={(event, payload) => sendToAgent(event, payload)}
 * />
 * ```
 */

export * from "./types";
export * from "./WorkspaceRenderer";
export * from "./validation";
export * from "./componentBindings";
