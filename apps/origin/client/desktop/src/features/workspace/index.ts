/**
 * Workspace Feature
 *
 * Agent-composed UI workspace rendering for the desktop shell.
 *
 * Components:
 * - WorkspacePlugin: Shell plugin for static workspace specs
 * - AgentWorkspaceView: Streaming workspace from AG-UI events
 * - useWorkspaceSpec: Hook for managing workspace state
 */

export { WorkspacePlugin, useWorkspaceSpec } from "./WorkspacePlugin";
export { AgentWorkspaceView } from "./AgentWorkspaceView";
