// Shared API client for BackBay BFF

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8081';

export interface ApiResponse<T> {
  data: T;
}

export interface ApiError {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public code: string,
    public status: number,
    public details?: unknown
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

export function isNetworkError(error: unknown): error is ApiRequestError {
  return error instanceof ApiRequestError && error.code === 'NETWORK';
}

let authToken: string | null = null;
let membraneToken: string | null = null;
let controllerToken: string | null = null;
let walletSessionToken: string | null = null;

/**
 * Set the auth token for API requests.
 * Call this after Supabase login to attach JWT to requests.
 */
export function setAuthToken(token: string | null): void {
  authToken = token;
}

/**
 * Set a Membrane SIWE session token for API requests.
 */
export function setMembraneSessionToken(token: string | null): void {
  membraneToken = token ? `membrane:${token}` : null;
}

/**
 * Set a Membrane Controller session token for API requests.
 */
export function setControllerSessionToken(sessionId: string | null): void {
  controllerToken = sessionId ? `controller:${sessionId}` : null;
}

/**
 * Set a wallet session token for API requests.
 */
export function setWalletSessionToken(address: string | null, sessionId: string | null): void {
  walletSessionToken = address && sessionId ? `wallet:${address}:${sessionId}` : null;
}

/**
 * Get the current auth token (for debugging/testing).
 */
export function getAuthToken(): string | null {
  return authToken;
}

/**
 * Core fetch wrapper for BFF API calls.
 * - Sends credentials (cookies) for guest identity
 * - Attaches Authorization header if token is set
 * - Unwraps { data: T } response format
 */
export async function fetchApi<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const url = `${API_BASE}/api/v1${path}`;

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...options?.headers,
  };

  const primaryToken =
    authToken ?? walletSessionToken ?? controllerToken ?? membraneToken ?? null;
  if (primaryToken) {
    (headers as Record<string, string>)['Authorization'] = `Bearer ${primaryToken}`;
  }
  if (authToken && walletSessionToken) {
    (headers as Record<string, string>)['X-Wallet-Session'] = walletSessionToken;
  }
  if (authToken && controllerToken) {
    (headers as Record<string, string>)['X-Controller-Session'] = controllerToken;
  }
  if (authToken && membraneToken) {
    (headers as Record<string, string>)['X-Membrane-Session'] = membraneToken;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include', // sends bb_guest_id cookie
    });
  } catch (error) {
    throw new ApiRequestError(
      'Network error',
      'NETWORK',
      0,
      error instanceof Error ? { message: error.message } : undefined
    );
  }

  if (!response.ok) {
    const error: ApiError = await response.json().catch(() => ({
      error: { code: 'UNKNOWN', message: response.statusText },
    }));
    throw new ApiRequestError(
      error.error.message,
      error.error.code,
      response.status,
      error.error.details
    );
  }

  const result: ApiResponse<T> = await response.json();
  return result.data;
}

/**
 * GET request helper
 */
export function get<T>(path: string): Promise<T> {
  return fetchApi<T>(path, { method: 'GET' });
}

/**
 * POST request helper
 */
export function post<T>(path: string, body?: unknown): Promise<T> {
  return fetchApi<T>(path, {
    method: 'POST',
    body: body ? JSON.stringify(body) : undefined,
  });
}

/**
 * PATCH request helper
 */
export function patch<T>(path: string, body?: unknown): Promise<T> {
  return fetchApi<T>(path, {
    method: 'PATCH',
    body: body ? JSON.stringify(body) : undefined,
  });
}

/**
 * PUT request helper
 */
export function put<T>(path: string, body?: unknown): Promise<T> {
  return fetchApi<T>(path, {
    method: 'PUT',
    body: body ? JSON.stringify(body) : undefined,
  });
}

/**
 * DELETE request helper
 */
export function del<T>(path: string): Promise<T> {
  return fetchApi<T>(path, { method: 'DELETE' });
}

/**
 * Client object for raw fetch-like API calls.
 * Returns Response objects (not unwrapped data) for manual handling.
 */
export const client = {
  async get(path: string): Promise<Response> {
    const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
    const headers: HeadersInit = { 'Content-Type': 'application/json' };
    if (authToken) {
      (headers as Record<string, string>)['Authorization'] = `Bearer ${authToken}`;
    }
    return fetch(url, { method: 'GET', headers, credentials: 'include' });
  },

  async post(path: string, body?: unknown): Promise<Response> {
    const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
    const headers: HeadersInit = { 'Content-Type': 'application/json' };
    if (authToken) {
      (headers as Record<string, string>)['Authorization'] = `Bearer ${authToken}`;
    }
    return fetch(url, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: body ? JSON.stringify(body) : undefined,
    });
  },

  async patch(path: string, body?: unknown): Promise<Response> {
    const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
    const headers: HeadersInit = { 'Content-Type': 'application/json' };
    if (authToken) {
      (headers as Record<string, string>)['Authorization'] = `Bearer ${authToken}`;
    }
    return fetch(url, {
      method: 'PATCH',
      headers,
      credentials: 'include',
      body: body ? JSON.stringify(body) : undefined,
    });
  },

  async delete(path: string): Promise<Response> {
    const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
    const headers: HeadersInit = { 'Content-Type': 'application/json' };
    if (authToken) {
      (headers as Record<string, string>)['Authorization'] = `Bearer ${authToken}`;
    }
    return fetch(url, { method: 'DELETE', headers, credentials: 'include' });
  },
};
