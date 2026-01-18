import { ApiRequestError, type ApiError, getAuthToken, post } from './client';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
const API_V1 = `${API_BASE}/api/v1`;

export type ConsecrateTemplateId = 'mvp' | 'obsidian' | 'finance' | 'brief' | 'pitch';
export type ConsecrateExecutionMode = 'cloud' | 'local';
export type ConsecrateRunStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface ConsecrateRunRequest {
  template_id: ConsecrateTemplateId;
  execution_mode: ConsecrateExecutionMode;
  include_iteration?: boolean;
  project_id?: string;
  document_id?: string;
  content?: string;
  seed_name?: string;
  price_usd?: number;
}

export interface ConsecrateRunResponse {
  run_id: string;
  status: ConsecrateRunStatus;
  execution_mode: ConsecrateExecutionMode;
  template_id: ConsecrateTemplateId;
  created_at: string;
}

export async function startConsecrateRun(
  payload: ConsecrateRunRequest
): Promise<ConsecrateRunResponse> {
  return post<ConsecrateRunResponse>('/consecrate/run', payload);
}

export interface ConsecratePlaybookRequest {
  template_id: ConsecrateTemplateId;
  include_iteration?: boolean;
}

export interface ConsecratePlaybookDownload {
  blob: Blob;
  filename: string;
  size: number;
}

function parseFilename(disposition: string | null): string | null {
  if (!disposition) return null;
  const match = disposition.match(/filename="?([^"]+)"?/i);
  return match?.[1] ?? null;
}

async function parseError(response: Response): Promise<ApiRequestError> {
  try {
    const error = (await response.json()) as ApiError;
    return new ApiRequestError(
      error.error.message,
      error.error.code,
      response.status,
      error.error.details
    );
  } catch {
    return new ApiRequestError(response.statusText, 'UNKNOWN', response.status);
  }
}

export async function fetchConsecratePlaybook(
  payload: ConsecratePlaybookRequest
): Promise<ConsecratePlaybookDownload> {
  const url = new URL(`${API_V1}/consecrate/playbook`);
  url.searchParams.set('template_id', payload.template_id);
  if (payload.include_iteration) {
    url.searchParams.set('include_iteration', 'true');
  }

  const headers: HeadersInit = {};
  const token = getAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    throw await parseError(response);
  }

  const blob = await response.blob();
  const filename =
    parseFilename(response.headers.get('Content-Disposition')) ??
    `canon-${payload.template_id}-playbook.md`;

  return { blob, filename, size: blob.size };
}
