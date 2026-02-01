import { env } from "../lib/env";
import { ApiError } from "./errors";

export interface KernelCreateIssueRequest {
  title: string;
  description?: string | null;
  priority?: string;
  tags?: string[];
  dk_risk?: string | null;
  dk_size?: string | null;
  dk_tool_hint?: string | null;
  acceptance_criteria?: string[];
  context_files?: string[];
}

export interface KernelIssue {
  id: string;
  title: string;
  status?: string | null;
  tags?: string[];
}

export interface KernelDispatchRequest {
  toolchain?: string | null;
  speculate?: boolean;
  parallelism?: number;
  dry_run?: boolean;
}

export interface KernelDispatchResponse {
  run_id: string;
  issue_id: string;
  workcell_id?: string | null;
  toolchain?: string | null;
  status: string;
  stream_url: string;
  ws_url: string;
}

export interface KernelRunStatusResponse {
  run_id: string;
  status: string;
  proof?: unknown;
  events?: unknown[];
  event_count?: number;
}

export interface KernelRunEventsResponse {
  run_id: string;
  events: unknown[];
  total: number;
  offset: number;
  limit: number;
}

export function isKernelConfigured(): boolean {
  return Boolean(env.KERNEL_URL && env.KERNEL_API_KEY);
}

function requireKernelConfigured(): { baseUrl: string; apiKey: string } {
  if (!env.KERNEL_URL) throw new ApiError("KERNEL_URL_MISSING", 503, "Kernel URL is not configured");
  if (!env.KERNEL_API_KEY) throw new ApiError("KERNEL_API_KEY_MISSING", 503, "Kernel API key is not configured");
  return { baseUrl: env.KERNEL_URL, apiKey: env.KERNEL_API_KEY };
}

async function kernelFetch(path: string, init?: RequestInit): Promise<Response> {
  const { baseUrl, apiKey } = requireKernelConfigured();
  const url = new URL(path.replace(/^\//, ""), baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);

  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${apiKey}`);
  headers.set("Accept", "application/json");
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(url, { ...init, headers });
}

export async function kernelCreateIssue(request: KernelCreateIssueRequest): Promise<KernelIssue> {
  const response = await kernelFetch("/api/issues", {
    method: "POST",
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new ApiError("KERNEL_CREATE_ISSUE_FAILED", 502, "Kernel create issue failed", {
      status: response.status,
      body: text,
    });
  }

  return (await response.json()) as KernelIssue;
}

export async function kernelDispatchIssue(issueId: string, request: KernelDispatchRequest): Promise<KernelDispatchResponse> {
  const response = await kernelFetch(`/api/issues/${encodeURIComponent(issueId)}/dispatch`, {
    method: "POST",
    body: JSON.stringify({
      toolchain: request.toolchain ?? null,
      speculate: request.speculate ?? false,
      parallelism: request.parallelism ?? 2,
      dry_run: request.dry_run ?? false,
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new ApiError("KERNEL_DISPATCH_FAILED", 502, "Kernel dispatch failed", {
      status: response.status,
      body: text,
    });
  }

  return (await response.json()) as KernelDispatchResponse;
}

export async function kernelGetRunStatus(runId: string): Promise<KernelRunStatusResponse> {
  const response = await kernelFetch(`/api/runs/${encodeURIComponent(runId)}`, { method: "GET" });
  if (!response.ok) {
    const text = await response.text();
    throw new ApiError("KERNEL_RUN_STATUS_FAILED", 502, "Kernel run status fetch failed", {
      status: response.status,
      body: text,
    });
  }
  return (await response.json()) as KernelRunStatusResponse;
}

export async function kernelGetRunEvents(runId: string, params: { limit: number; offset: number }): Promise<KernelRunEventsResponse> {
  const qp = new URLSearchParams({ limit: String(params.limit), offset: String(params.offset) });
  const response = await kernelFetch(`/api/runs/${encodeURIComponent(runId)}/events?${qp.toString()}`, { method: "GET" });
  if (!response.ok) {
    const text = await response.text();
    throw new ApiError("KERNEL_RUN_EVENTS_FAILED", 502, "Kernel run events fetch failed", {
      status: response.status,
      body: text,
    });
  }
  return (await response.json()) as KernelRunEventsResponse;
}

export async function kernelGetRunReceipt(runId: string): Promise<Record<string, unknown>> {
  const response = await kernelFetch(`/api/runs/${encodeURIComponent(runId)}/receipt`, { method: "GET" });
  if (!response.ok) {
    const text = await response.text();
    throw new ApiError("KERNEL_RUN_RECEIPT_FAILED", 502, "Kernel run receipt fetch failed", {
      status: response.status,
      body: text,
    });
  }
  return (await response.json()) as Record<string, unknown>;
}

