export type ArchiveScope = "global" | "project";

export type ArchiveKind = "artifact" | "memory" | "run";

export interface ArchiveFilters {
  kinds: ArchiveKind[];
  memoryStatus: string[];
  artifactKinds: string[];
}

export interface ArchiveCollection {
  id: string;
  title: string;
  scope: ArchiveScope;
  query: string;
  filters: ArchiveFilters;
  pinnedEntityIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ArchiveEntity {
  id: string;
  kind: ArchiveKind;
  title: string;
  subtitle?: string;
  score?: number;
  repoPath?: string;
  runId?: string | null;
  meta?: Record<string, unknown>;
}

export interface CocoIndexStatus {
  ok: boolean;
  version?: string | null;
  error?: string | null;
}

export interface ArtifactSearchRow {
  artifact_id?: string;
  repo_path?: string;
  run_id?: string | null;
  artifact_kind?: string;
  content_type?: string;
  snippet?: string;
  start?: number;
  end?: number;
  score?: number;
}

export interface RunSearchRow {
  run_id?: string;
  score?: number;
  label?: string;
  command?: string;
  started_ms?: number;
  project_root?: string | null;
  exit_code?: number | null;
  ended_ms?: number | null;
  issue_id?: string | null;
  issue_title?: string | null;
  toolchain?: string | null;
  job_type?: string | null;
  speculate_mode?: boolean | null;
  speculate_tag?: string | null;
  telemetry_toolchain?: string | null;
  telemetry_model?: string | null;
  telemetry_status?: string | null;
  telemetry_duration_ms?: number | null;
  total_cost_usd?: number | null;
  input_tokens?: number | null;
  output_tokens?: number | null;
  world_id?: string | null;
  world_config_id?: string | null;
  world_version?: string | null;
}

export interface MemorySearchRow {
  memory_id?: string;
  visibility?: "shared" | "individual";
  repo_path?: string;
  title?: string;
  status?: string;
  scope?: string;
  tags?: string[];
  related_issue_ids?: string[];
  created?: string;
  updated?: string;
  snippet?: string;
  score?: number;
}

export interface MemoryDetailRow {
  memory_id?: string;
  visibility?: "shared" | "individual";
  repo_path?: string;
  title?: string;
  status?: string;
  scope?: string;
  tags?: string[];
  related_issue_ids?: string[];
  created?: string;
  updated?: string;
  content_md?: string;
  citations?: Array<Record<string, unknown>>;
}
