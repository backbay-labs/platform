/**
 * Industry API Client
 *
 * Client functions for interacting with the Industry CRUD endpoints.
 */

import { client } from "./client";

// -----------------------------------------------------------------------------
// Types (mirror from BFF DTOs)
// -----------------------------------------------------------------------------

export type IndustryType = "api" | "agent" | "kernel" | "pipeline" | "custom";
export type IndustryStatus = "active" | "idle" | "deploying" | "stopped" | "error";
export type IndustryAction = "start" | "stop" | "restart" | "deploy";

export interface Industry {
  id: string;
  name: string;
  type: IndustryType;
  status: IndustryStatus;
  description?: string;
  endpoint?: string;
  port?: number;
  config?: Record<string, unknown>;
  workcellId?: string;
  createdAt: string;
  updatedAt: string;
  uptime?: number;
  requestCount?: number;
  errorCount?: number;
  lastActivity?: string;
}

export interface IndustryTemplate {
  id: string;
  name: string;
  type: IndustryType;
  description: string;
  defaultConfig: Record<string, unknown>;
  requiredEnv: string[];
  ports: {
    name: string;
    port: number;
    protocol: "http" | "https" | "ws" | "tcp";
  }[];
  healthCheck?: {
    path: string;
    interval: number;
    timeout: number;
  };
}

export interface IndustryLog {
  timestamp: string;
  level: "info" | "warn" | "error" | "debug";
  message: string;
}

export interface CreateIndustryInput {
  name: string;
  type: IndustryType;
  description?: string;
  templateId?: string;
  config?: Record<string, unknown>;
  workcellId?: string;
  autoStart?: boolean;
}

export interface UpdateIndustryInput {
  name?: string;
  description?: string;
  config?: Record<string, unknown>;
}

// -----------------------------------------------------------------------------
// API Functions
// -----------------------------------------------------------------------------

const BASE_PATH = "/api/v1/industry";

/**
 * Extract error message from response
 */
async function extractError(res: Response, fallback: string): Promise<string> {
  try {
    const body = await res.json();
    return body.message || body.error || `${fallback} (${res.status})`;
  } catch {
    return `${fallback} (${res.status})`;
  }
}

/**
 * List all industry templates
 */
export async function listTemplates(): Promise<IndustryTemplate[]> {
  const res = await client.get(`${BASE_PATH}/templates`);
  if (!res.ok) throw new Error(await extractError(res, "Failed to fetch templates"));
  const data = await res.json();
  return data.templates;
}

/**
 * Get a specific template by ID
 */
export async function getTemplate(id: string): Promise<IndustryTemplate> {
  const res = await client.get(`${BASE_PATH}/templates/${id}`);
  if (!res.ok) throw new Error(await extractError(res, "Template not found"));
  return res.json();
}

/**
 * List all industries
 */
export async function listIndustries(filters?: {
  type?: IndustryType;
  status?: IndustryStatus;
}): Promise<Industry[]> {
  const params = new URLSearchParams();
  if (filters?.type) params.append("type", filters.type);
  if (filters?.status) params.append("status", filters.status);

  const queryString = params.toString();
  const url = queryString ? `${BASE_PATH}?${queryString}` : BASE_PATH;

  const res = await client.get(url);
  if (!res.ok) throw new Error(await extractError(res, "Failed to fetch industries"));
  const data = await res.json();
  return data.industries;
}

/**
 * Get a specific industry by ID
 */
export async function getIndustry(id: string): Promise<Industry> {
  const res = await client.get(`${BASE_PATH}/${id}`);
  if (!res.ok) throw new Error(await extractError(res, "Industry not found"));
  return res.json();
}

/**
 * Create a new industry
 */
export async function createIndustry(input: CreateIndustryInput): Promise<Industry> {
  const res = await client.post(BASE_PATH, input);
  if (!res.ok) throw new Error(await extractError(res, "Failed to create industry"));
  return res.json();
}

/**
 * Update an industry
 */
export async function updateIndustry(id: string, input: UpdateIndustryInput): Promise<Industry> {
  const res = await client.patch(`${BASE_PATH}/${id}`, input);
  if (!res.ok) throw new Error(await extractError(res, "Failed to update industry"));
  return res.json();
}

/**
 * Delete an industry
 */
export async function deleteIndustry(id: string): Promise<void> {
  const res = await client.delete(`${BASE_PATH}/${id}`);
  if (!res.ok) throw new Error(await extractError(res, "Failed to delete industry"));
}

/**
 * Execute an action on an industry (start/stop/restart/deploy)
 */
export async function executeIndustryAction(
  id: string,
  action: IndustryAction
): Promise<Industry> {
  const res = await client.post(`${BASE_PATH}/${id}/action`, { action });
  if (!res.ok) throw new Error(await extractError(res, "Failed to execute action"));
  return res.json();
}

/**
 * Get industry logs
 */
export async function getIndustryLogs(
  id: string,
  limit = 100
): Promise<{ industryId: string; logs: IndustryLog[] }> {
  const res = await client.get(`${BASE_PATH}/${id}/logs?limit=${limit}`);
  if (!res.ok) throw new Error(await extractError(res, "Failed to fetch logs"));
  return res.json();
}

// -----------------------------------------------------------------------------
// Convenience API Object
// -----------------------------------------------------------------------------

export const industryApi = {
  listTemplates,
  getTemplate,
  listIndustries,
  getIndustry,
  createIndustry,
  updateIndustry,
  deleteIndustry,
  executeAction: executeIndustryAction,
  getLogs: getIndustryLogs,
};
