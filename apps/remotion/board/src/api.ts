import type { ClipInfo, DiffEntry, RenderJob, AssemblyJob } from "./types";

export async function fetchProjects(): Promise<string[]> {
  const res = await fetch("/api/projects");
  if (!res.ok) throw new Error(`Failed to fetch projects: ${res.statusText}`);
  const data = await res.json();
  return data.projects;
}

export async function fetchClips(slug: string): Promise<ClipInfo[]> {
  const res = await fetch(`/api/projects/${encodeURIComponent(slug)}/clips`);
  if (!res.ok) throw new Error(`Failed to fetch clips: ${res.statusText}`);
  const data = await res.json();
  return data.clips;
}

export async function fetchClipProps(
  slug: string,
  file: string,
): Promise<Record<string, unknown>> {
  const res = await fetch(
    `/api/projects/${encodeURIComponent(slug)}/clips/${encodeURIComponent(file)}`,
  );
  if (!res.ok) throw new Error(`Failed to fetch clip props: ${res.statusText}`);
  return res.json();
}

export async function saveClipProps(
  slug: string,
  file: string,
  props: Record<string, unknown>,
): Promise<void> {
  const res = await fetch(
    `/api/projects/${encodeURIComponent(slug)}/clips/${encodeURIComponent(file)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(props),
    },
  );
  if (!res.ok) throw new Error(`Failed to save clip props: ${res.statusText}`);
}

export async function fetchDiff(
  slug: string,
  file: string,
): Promise<DiffEntry[]> {
  const res = await fetch(
    `/api/projects/${encodeURIComponent(slug)}/clips/${encodeURIComponent(file)}/diff`,
  );
  if (!res.ok) throw new Error(`Failed to fetch diff: ${res.statusText}`);
  const data = await res.json();
  return data.diff;
}

export async function startRender(
  slug: string,
  file: string,
  compositionType: string,
): Promise<string> {
  const res = await fetch("/api/render", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug, file, compositionType }),
  });
  if (!res.ok) throw new Error(`Failed to start render: ${res.statusText}`);
  const data = await res.json();
  return data.jobId;
}

export function subscribeRenderProgress(
  jobId: string,
  onProgress: (data: RenderJob) => void,
): () => void {
  const source = new EventSource(`/api/render/${encodeURIComponent(jobId)}/progress`);

  source.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      onProgress({ jobId, ...data });
    } catch {
      // Ignore parse errors
    }
  };

  source.onerror = () => {
    onProgress({
      jobId,
      progress: 0,
      status: "error",
      error: "SSE connection lost",
    });
    source.close();
  };

  return () => source.close();
}

export async function startAssembly(
  slug: string,
  clips: string[],
): Promise<string> {
  const res = await fetch("/api/assembly", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug, clips }),
  });
  if (!res.ok) throw new Error(`Failed to start assembly: ${res.statusText}`);
  const data = await res.json();
  return data.jobId;
}

export function subscribeAssemblyProgress(
  jobId: string,
  onProgress: (data: AssemblyJob) => void,
): () => void {
  const source = new EventSource(`/api/assembly/${encodeURIComponent(jobId)}/progress`);

  source.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      onProgress({ jobId, ...data });
    } catch {
      // Ignore parse errors
    }
  };

  source.onerror = () => {
    onProgress({
      jobId,
      progress: 0,
      status: "error",
      error: "SSE connection lost",
    });
    source.close();
  };

  return () => source.close();
}
