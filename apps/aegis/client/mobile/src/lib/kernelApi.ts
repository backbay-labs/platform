/**
 * Cyntra Kernel API Client
 *
 * Connects to the kernel's REST API for beads, workcells, and runs.
 * WebSocket support for real-time updates.
 */

import type {
  Bead,
  BeadPriority,
  BeadStatus,
  ToolchainId,
  KernelState,
  Workcell,
  KernelRun,
} from "./kernelTypes";

// Configuration
const DEFAULT_KERNEL_API_URL = process.env.EXPO_PUBLIC_KERNEL_API_URL || "http://localhost:8420";
const API_TIMEOUT = 10000;
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1000;

// Types for API responses
export interface ApiResponse<T> {
  data: T;
  error?: string;
}

export interface ConnectionStatus {
  connected: boolean;
  latencyMs?: number;
  error?: string;
}

export interface BeadCreateInput {
  title: string;
  body?: string;
  priority?: BeadPriority;
  tags?: string[];
  toolchainHint?: ToolchainId;
}

export interface BeadUpdateInput {
  title?: string;
  body?: string;
  priority?: BeadPriority;
  status?: BeadStatus;
  toolchainHint?: ToolchainId | null;
  tags?: string[];
}

export interface BeadsListParams {
  status?: BeadStatus | "all";
  priority?: BeadPriority | "all";
  toolchain?: ToolchainId | "all";
  search?: string;
  limit?: number;
  offset?: number;
}

class KernelApiClient {
  private baseUrl: string;
  private wsConnection: WebSocket | null = null;
  private listeners: Map<string, Set<(data: unknown) => void>> = new Map();

  constructor(baseUrl: string = DEFAULT_KERNEL_API_URL) {
    this.baseUrl = baseUrl;
  }

  // Update the base URL (reconnects WebSocket if connected)
  setBaseUrl(url: string): void {
    const wasConnected = this.wsConnection?.readyState === WebSocket.OPEN;
    if (wasConnected) {
      this.disconnect();
    }
    this.baseUrl = url;
    if (wasConnected) {
      this.connect();
    }
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  // ─────────────────────────────────────────────────────────────
  // HTTP Helpers
  // ─────────────────────────────────────────────────────────────

  private async sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private isRetryableError(error: string): boolean {
    const retryablePatterns = [
      "network request failed",
      "network error",
      "timeout",
      "econnrefused",
      "enotfound",
      "socket hang up",
    ];
    const lowerError = error.toLowerCase();
    return retryablePatterns.some((pattern) => lowerError.includes(pattern));
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
    retries: number = MAX_RETRIES
  ): Promise<ApiResponse<T>> {
    let lastError = "Unknown error";

    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), API_TIMEOUT);

      try {
        const response = await fetch(`${this.baseUrl}${endpoint}`, {
          ...options,
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            ...options.headers,
          },
        });

        clearTimeout(timeout);

        if (!response.ok) {
          const errorText = await response.text();
          const errorMsg = errorText || `HTTP ${response.status}`;

          // Don't retry client errors (4xx) except 429 (rate limit)
          if (response.status >= 400 && response.status < 500 && response.status !== 429) {
            return { data: null as T, error: errorMsg };
          }

          lastError = errorMsg;
          if (attempt < retries) {
            const delay = RETRY_DELAY_MS * Math.pow(2, attempt); // Exponential backoff
            await this.sleep(delay);
            continue;
          }
          return { data: null as T, error: lastError };
        }

        const data = await response.json();
        return { data };
      } catch (err) {
        clearTimeout(timeout);

        if (err instanceof Error && err.name === "AbortError") {
          lastError = "Request timeout";
        } else {
          lastError = err instanceof Error ? err.message : "Unknown error";
        }

        // Check if error is retryable
        if (attempt < retries && this.isRetryableError(lastError)) {
          const delay = RETRY_DELAY_MS * Math.pow(2, attempt);
          await this.sleep(delay);
          continue;
        }

        return { data: null as T, error: lastError };
      }
    }

    return { data: null as T, error: lastError };
  }

  // ─────────────────────────────────────────────────────────────
  // Kernel Status
  // ─────────────────────────────────────────────────────────────

  async getStatus(): Promise<ApiResponse<KernelState>> {
    return this.request<KernelState>("/api/kernel/status");
  }

  async getWorkcells(): Promise<ApiResponse<Workcell[]>> {
    return this.request<Workcell[]>("/api/kernel/workcells");
  }

  async getRecentRuns(limit: number = 10): Promise<ApiResponse<KernelRun[]>> {
    return this.request<KernelRun[]>(`/api/kernel/runs?limit=${limit}`);
  }

  async killWorkcell(workcellId: string): Promise<ApiResponse<{ success: boolean }>> {
    return this.request(`/api/kernel/workcells/${workcellId}/kill`, { method: "POST" });
  }

  async triggerRun(): Promise<ApiResponse<{ runId: string }>> {
    return this.request("/api/kernel/run", { method: "POST" });
  }

  // ─────────────────────────────────────────────────────────────
  // Beads CRUD
  // ─────────────────────────────────────────────────────────────

  async listBeads(params: BeadsListParams = {}): Promise<ApiResponse<Bead[]>> {
    const query = new URLSearchParams();
    if (params.status && params.status !== "all") query.set("status", params.status);
    if (params.priority && params.priority !== "all") query.set("priority", params.priority);
    if (params.toolchain && params.toolchain !== "all") query.set("toolchain", params.toolchain);
    if (params.search) query.set("search", params.search);
    if (params.limit) query.set("limit", String(params.limit));
    if (params.offset) query.set("offset", String(params.offset));

    const queryStr = query.toString();
    return this.request<Bead[]>(`/api/beads${queryStr ? `?${queryStr}` : ""}`);
  }

  async getBead(beadId: string): Promise<ApiResponse<Bead>> {
    return this.request<Bead>(`/api/beads/${beadId}`);
  }

  async createBead(input: BeadCreateInput): Promise<ApiResponse<Bead>> {
    return this.request<Bead>("/api/beads", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  async updateBead(beadId: string, input: BeadUpdateInput): Promise<ApiResponse<Bead>> {
    return this.request<Bead>(`/api/beads/${beadId}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  }

  async archiveBead(beadId: string): Promise<ApiResponse<{ success: boolean }>> {
    return this.request(`/api/beads/${beadId}/archive`, { method: "POST" });
  }

  async boostBeadPriority(beadId: string): Promise<ApiResponse<Bead>> {
    return this.request<Bead>(`/api/beads/${beadId}/boost`, { method: "POST" });
  }

  // ─────────────────────────────────────────────────────────────
  // WebSocket for Real-time Updates
  // ─────────────────────────────────────────────────────────────

  connect(): void {
    if (this.wsConnection?.readyState === WebSocket.OPEN) return;

    const wsUrl = this.baseUrl.replace(/^http/, "ws") + "/ws";
    this.wsConnection = new WebSocket(wsUrl);

    this.wsConnection.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        const eventType = message.type as string;
        const listeners = this.listeners.get(eventType);
        if (listeners) {
          listeners.forEach((cb) => cb(message.data));
        }
      } catch {
        // Ignore malformed messages
      }
    };

    this.wsConnection.onclose = () => {
      // Auto-reconnect after 3 seconds
      setTimeout(() => this.connect(), 3000);
    };

    this.wsConnection.onerror = () => {
      this.wsConnection?.close();
    };
  }

  disconnect(): void {
    this.wsConnection?.close();
    this.wsConnection = null;
  }

  on<T>(event: string, callback: (data: T) => void): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback as (data: unknown) => void);

    return () => {
      this.listeners.get(event)?.delete(callback as (data: unknown) => void);
    };
  }
}

// Singleton instance
export const kernelApi = new KernelApiClient();

// Export class for testing
export { KernelApiClient };
