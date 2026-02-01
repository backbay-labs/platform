/**
 * Cockpit Types - Mode-scoped workspace manifests
 *
 * A "Cockpit" is a workspace layered over a project + workcells:
 * - App surface area (existing plugin IDs) + navigation layout
 * - Cockpit-scoped resources (kernels, workcell pools, KBs, packages, mounts)
 * - Tunnels (structured communication channels)
 * - Cockpit-scoped runtime state + migrations
 */
import type { AppId } from "../plugins/types";
import type { ShellMode } from "../modes/types";

export type CockpitId = string;

export type CockpitNodeType = "command" | "creation" | "intelligence";

export interface CockpitAppRef {
  appId: AppId;
  enabled: boolean;
  order: number;
  role?: "primary" | "utility" | "panel";
}

export type CockpitWorkspaceLayout =
  | {
      kind: "stack";
      /** Which app becomes the primary viewport when activating this cockpit */
      homeAppId: AppId;
    };

// =============================================================================
// Resources (Phase B/C)
// =============================================================================

export type CockpitResourceKind =
  | "kernel"
  | "workcellPool"
  | "knowledgeBase"
  | "skillNetwork"
  | "model"
  | "infra"
  | "package"
  | "workflow"
  | "filesystemMount";

export interface CockpitResourceNodeBase {
  id: string;
  kind: CockpitResourceKind;
  label: string;
  description?: string;
}

export interface CockpitKernelResourceNode extends CockpitResourceNodeBase {
  kind: "kernel";
  config: {
    /** Optional pinned kernel version (semantic or git SHA) */
    version?: string;
    /** Optional command entrypoint (e.g. `python -m cyntra.kernel`) */
    command?: string;
    /** Environment injected into job starts */
    env?: Record<string, string>;
  };
}

export interface CockpitWorkcellPoolResourceNode extends CockpitResourceNodeBase {
  kind: "workcellPool";
  config: {
    /** Path relative to project root (or absolute) used for workcell placement */
    root?: string;
    /** Pool concurrency hint */
    maxConcurrent?: number;
  };
}

export interface CockpitKnowledgeBaseResourceNode extends CockpitResourceNodeBase {
  kind: "knowledgeBase";
  config: {
    /** Local path, remote URI, or logical name */
    source: string;
  };
}

export interface CockpitSkillNetworkResourceNode extends CockpitResourceNodeBase {
  kind: "skillNetwork";
  config: {
    source: string;
  };
}

export interface CockpitModelResourceNode extends CockpitResourceNodeBase {
  kind: "model";
  config: {
    provider?: string;
    model?: string;
    endpoint?: string;
  };
}

export interface CockpitInfraResourceNode extends CockpitResourceNodeBase {
  kind: "infra";
  config: {
    provider?: string;
    region?: string;
    details?: Record<string, unknown>;
  };
}

export interface CockpitPackageResourceNode extends CockpitResourceNodeBase {
  kind: "package";
  config: {
    name: string;
    version?: string;
    source?: string;
  };
}

export interface CockpitWorkflowResourceNode extends CockpitResourceNodeBase {
  kind: "workflow";
  config: {
    id: string;
    source?: string;
  };
}

export interface CockpitFilesystemMountResourceNode extends CockpitResourceNodeBase {
  kind: "filesystemMount";
  config: {
    path: string;
    mode?: "ro" | "rw";
  };
}

export type CockpitResourceNode =
  | CockpitKernelResourceNode
  | CockpitWorkcellPoolResourceNode
  | CockpitKnowledgeBaseResourceNode
  | CockpitSkillNetworkResourceNode
  | CockpitModelResourceNode
  | CockpitInfraResourceNode
  | CockpitPackageResourceNode
  | CockpitWorkflowResourceNode
  | CockpitFilesystemMountResourceNode;

export type CockpitResourceEdgeType = "uses" | "dependsOn" | "mounts" | "feeds" | "syncs";

export interface CockpitResourceEdge {
  from: string;
  to: string;
  type: CockpitResourceEdgeType;
  label?: string;
}

export interface CockpitResourceGraph {
  nodes: CockpitResourceNode[];
  edges: CockpitResourceEdge[];
}

export interface CockpitResourceBindings {
  activeKernelId: string | null;
  activeWorkcellPoolId: string | null;
  defaultKnowledgeBaseId: string | null;
  defaultSkillNetworkId: string | null;
}

export type CockpitTunnelKind = "rpc" | "events" | "artifacts" | "logs" | "chat" | "custom";

export interface CockpitTunnel {
  id: string;
  kind: CockpitTunnelKind;
  label: string;
  description?: string;
  /** Logical endpoint identifier (e.g., `kernel`, `membrane`, `cloud`) */
  endpoint?: string;
  /** Arbitrary config for adapters */
  config?: Record<string, unknown>;
}

// =============================================================================
// Sync / Sharing policy (Phase D)
// =============================================================================

export type CockpitShareScope = "private" | "project" | "team" | "public";

export interface CockpitSyncPolicy {
  scope: CockpitShareScope;
  autoShare: boolean;
  autoPull: boolean;
  autoPush: boolean;
  conflictStrategy: "prompt" | "local-wins" | "remote-wins" | "merge";
}

/**
 * Cockpit manifest (persisted configuration).
 * Built-ins are shipped with the app and treated as read-only.
 */
export interface CockpitManifest {
  id: CockpitId;
  mode: ShellMode;
  nodeType: CockpitNodeType;
  name: string;
  icon?: string;
  isBuiltIn: boolean;
  apps: CockpitAppRef[];
  layout: CockpitWorkspaceLayout;
  resources: CockpitResourceGraph;
  bindings: CockpitResourceBindings;
  tunnels: CockpitTunnel[];
  sync: CockpitSyncPolicy;
  createdAt?: number;
  updatedAt?: number;
}

export interface CockpitRuntimeState {
  schemaVersion: 1;
  /** Per-app state for restoring UI context when switching cockpits. */
  appStates: Record<AppId, { version: number; data: unknown }>;
  /** Cockpit-scoped opaque resource state (e.g. tunnel cursors, active selections). */
  resourceState?: Record<string, unknown>;
  lastUsedAt?: number;
}

export interface CockpitEffective extends CockpitManifest {
  /** Persisted per-app state (separate from layout). */
  state: CockpitRuntimeState;
}

export interface CockpitProjectStorageDataV2 {
  /** Active cockpit per mode (can reference built-in IDs). */
  activeByMode: Partial<Record<ShellMode, CockpitId>>;
  /** User-defined cockpits for this project (no built-ins stored). */
  userCockpits: CockpitManifest[];
  /** Runtime state for both built-in + user cockpits. */
  stateByCockpitId: Record<CockpitId, CockpitRuntimeState>;
}

export interface CockpitStorageDataV2 {
  version: 2;
  /** Per-project cockpit storage. Use `"default"` when no project is active. */
  projects: Record<string, CockpitProjectStorageDataV2>;
}

// =============================================================================
// Legacy v1 types (for migration only)
// =============================================================================

export interface CockpitTabV1 {
  appId: AppId;
  visible: boolean;
  order: number;
}

export interface CockpitLayoutV1 {
  id: CockpitId;
  mode: ShellMode;
  name: string;
  icon?: string;
  isBuiltIn: boolean;
  tabs: CockpitTabV1[];
  createdAt?: number;
  updatedAt?: number;
}

export interface CockpitRuntimeStateV1 {
  appStates: Record<AppId, unknown>;
  lastUsedAt?: number;
}

export interface CockpitStorageDataV1 {
  version: 1;
  activeByMode: Partial<Record<ShellMode, CockpitId>>;
  userCockpits: CockpitLayoutV1[];
  stateByCockpitId: Record<CockpitId, CockpitRuntimeStateV1>;
}
