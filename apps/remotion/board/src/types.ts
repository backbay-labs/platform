export interface ClipInfo {
  file: string;
  compositionType: string;
  props: Record<string, unknown>;
}

export interface Project {
  slug: string;
  clips: ClipInfo[];
}

export interface RenderJob {
  jobId: string;
  progress: number;
  status: "rendering" | "complete" | "error";
  error?: string;
}

export interface AssemblyJob {
  jobId: string;
  progress: number;
  status: "assembling" | "complete" | "error";
  error?: string;
}

export interface DiffEntry {
  path: string;
  type: "added" | "removed" | "changed";
  oldValue?: unknown;
  newValue?: unknown;
}
