/**
 * Connection Testers for Each Integration
 *
 * Real API validation functions for each supported integration.
 */

import type { ConnectionTestResult, UsageStats } from './types';
import { secureStorage } from './secureStorage';

type FetchOptions = Parameters<typeof fetch>[1];

// =============================================================================
// Generic Test Helpers
// =============================================================================

async function fetchWithTimeout(
  url: string,
  options: FetchOptions,
  timeoutMs = 10000
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    return response;
  } finally {
    clearTimeout(timeoutId);
  }
}

function measureLatency<T>(fn: () => Promise<T>): Promise<{ result: T; latencyMs: number }> {
  const start = performance.now();
  return fn().then((result) => ({
    result,
    latencyMs: Math.round(performance.now() - start),
  }));
}

// =============================================================================
// AI Provider Testers
// =============================================================================

export async function testAnthropic(integrationId: string): Promise<ConnectionTestResult> {
  const storage = secureStorage();
  const apiKey = await storage.getCredential(integrationId, 'apiKey');

  if (!apiKey) {
    return { success: false, message: 'API key not configured' };
  }

  try {
    const { result: response, latencyMs } = await measureLatency(() =>
      fetchWithTimeout(
        'https://api.anthropic.com/v1/messages',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: 'claude-3-haiku-20240307',
            max_tokens: 1,
            messages: [{ role: 'user', content: 'Hi' }],
          }),
        },
        10000
      )
    );

    if (response.ok) {
      return {
        success: true,
        message: 'Connected to Anthropic API',
        latencyMs,
      };
    }

    const error = await response.json().catch(() => ({}));
    return {
      success: false,
      message: error.error?.message || `HTTP ${response.status}`,
      latencyMs,
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Connection failed',
    };
  }
}

export async function testOpenAI(integrationId: string): Promise<ConnectionTestResult> {
  const storage = secureStorage();
  const apiKey = await storage.getCredential(integrationId, 'apiKey');

  if (!apiKey) {
    return { success: false, message: 'API key not configured' };
  }

  try {
    const { result: response, latencyMs } = await measureLatency(() =>
      fetchWithTimeout(
        'https://api.openai.com/v1/models',
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${apiKey}`,
          },
        },
        10000
      )
    );

    if (response.ok) {
      return {
        success: true,
        message: 'Connected to OpenAI API',
        latencyMs,
      };
    }

    const error = await response.json().catch(() => ({}));
    return {
      success: false,
      message: error.error?.message || `HTTP ${response.status}`,
      latencyMs,
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Connection failed',
    };
  }
}

export async function testHuggingFace(integrationId: string): Promise<ConnectionTestResult> {
  const storage = secureStorage();
  const token = await storage.getCredential(integrationId, 'token');

  if (!token) {
    return { success: false, message: 'Token not configured' };
  }

  try {
    const { result: response, latencyMs } = await measureLatency(() =>
      fetchWithTimeout(
        'https://huggingface.co/api/whoami-v2',
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
        10000
      )
    );

    if (response.ok) {
      const data = await response.json();
      return {
        success: true,
        message: `Connected as ${data.name || 'user'}`,
        latencyMs,
        details: { name: data.name },
      };
    }

    return {
      success: false,
      message: `HTTP ${response.status}`,
      latencyMs,
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Connection failed',
    };
  }
}

// =============================================================================
// Cloud Infrastructure Testers
// =============================================================================

export async function testSupabase(integrationId: string): Promise<ConnectionTestResult> {
  const storage = secureStorage();
  const projectUrl = await storage.getCredential(integrationId, 'projectUrl');
  const anonKey = await storage.getCredential(integrationId, 'anonKey');

  if (!projectUrl || !anonKey) {
    return { success: false, message: 'Project URL and Anon Key required' };
  }

  try {
    const { result: response, latencyMs } = await measureLatency(() =>
      fetchWithTimeout(
        `${projectUrl}/rest/v1/`,
        {
          method: 'GET',
          headers: {
            apikey: anonKey,
            Authorization: `Bearer ${anonKey}`,
          },
        },
        10000
      )
    );

    if (response.ok || response.status === 200) {
      return {
        success: true,
        message: 'Connected to Supabase',
        latencyMs,
      };
    }

    return {
      success: false,
      message: `HTTP ${response.status}`,
      latencyMs,
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Connection failed',
    };
  }
}

export async function testGitHub(integrationId: string): Promise<ConnectionTestResult> {
  const storage = secureStorage();
  const token = await storage.getCredential(integrationId, 'token');

  if (!token) {
    return { success: false, message: 'Token not configured' };
  }

  try {
    const { result: response, latencyMs } = await measureLatency(() =>
      fetchWithTimeout(
        'https://api.github.com/user',
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json',
          },
        },
        10000
      )
    );

    if (response.ok) {
      const data = await response.json();

      // Get rate limit info for usage
      const rateLimit = {
        limit: parseInt(response.headers.get('x-ratelimit-limit') || '5000'),
        remaining: parseInt(response.headers.get('x-ratelimit-remaining') || '5000'),
        reset: response.headers.get('x-ratelimit-reset'),
      };

      const usage: UsageStats = {
        current: rateLimit.limit - rateLimit.remaining,
        limit: rateLimit.limit,
        unit: 'requests',
        period: 'hourly',
        percentage: Math.round(((rateLimit.limit - rateLimit.remaining) / rateLimit.limit) * 100),
        resetAt: rateLimit.reset
          ? new Date(parseInt(rateLimit.reset) * 1000).toISOString()
          : undefined,
      };

      return {
        success: true,
        message: `Connected as @${data.login}`,
        latencyMs,
        details: { login: data.login, name: data.name },
        usage,
      };
    }

    return {
      success: false,
      message: `HTTP ${response.status}`,
      latencyMs,
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Connection failed',
    };
  }
}

export async function testRunPod(integrationId: string): Promise<ConnectionTestResult> {
  const storage = secureStorage();
  const apiKey = await storage.getCredential(integrationId, 'apiKey');

  if (!apiKey) {
    return { success: false, message: 'API key not configured' };
  }

  try {
    const { result: response, latencyMs } = await measureLatency(() =>
      fetchWithTimeout(
        'https://api.runpod.io/graphql',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            query: '{ myself { id email } }',
          }),
        },
        10000
      )
    );

    if (response.ok) {
      const data = await response.json();
      if (data.data?.myself) {
        return {
          success: true,
          message: `Connected as ${data.data.myself.email || 'user'}`,
          latencyMs,
        };
      }
    }

    return {
      success: false,
      message: 'Invalid API key',
      latencyMs,
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Connection failed',
    };
  }
}

// =============================================================================
// 3D Generation Testers
// =============================================================================

export async function testMeshy(integrationId: string): Promise<ConnectionTestResult> {
  const storage = secureStorage();
  const apiKey = await storage.getCredential(integrationId, 'apiKey');

  if (!apiKey) {
    return { success: false, message: 'API key not configured' };
  }

  try {
    const { result: response, latencyMs } = await measureLatency(() =>
      fetchWithTimeout(
        'https://api.meshy.ai/v1/text-to-3d',
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${apiKey}`,
          },
        },
        10000
      )
    );

    // Meshy returns 200 for valid keys even on GET (lists tasks)
    if (response.ok || response.status === 200) {
      return {
        success: true,
        message: 'Connected to Meshy API',
        latencyMs,
      };
    }

    return {
      success: false,
      message: `HTTP ${response.status}`,
      latencyMs,
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Connection failed',
    };
  }
}

// =============================================================================
// Local Tool Testers
// =============================================================================

export async function testBlender(_integrationId: string): Promise<ConnectionTestResult> {
  // For local tools, we can't easily verify from the browser
  // This would need Tauri backend to check file existence
  return {
    success: true,
    message: 'Local installation (verify path manually)',
    details: { note: 'Verification requires Tauri backend' },
  };
}

export async function testGodot(_integrationId: string): Promise<ConnectionTestResult> {
  return {
    success: true,
    message: 'Local installation (verify path manually)',
    details: { note: 'Verification requires Tauri backend' },
  };
}

// =============================================================================
// Connection Tester Registry
// =============================================================================

type ConnectionTester = (integrationId: string) => Promise<ConnectionTestResult>;

export const connectionTesters: Record<string, ConnectionTester> = {
  anthropic: testAnthropic,
  openai: testOpenAI,
  huggingface: testHuggingFace,
  supabase: testSupabase,
  github: testGitHub,
  runpod: testRunPod,
  meshy: testMeshy,
  blender: testBlender,
  godot: testGodot,
};

/**
 * Test a connection for any integration
 */
export async function testIntegrationConnection(
  integrationId: string
): Promise<ConnectionTestResult> {
  const tester = connectionTesters[integrationId];

  if (tester) {
    return tester(integrationId);
  }

  // Default: assume connected if we have stored credentials
  const storage = secureStorage();
  const hasCredentials = (await storage.listIntegrations()).includes(integrationId);

  if (hasCredentials) {
    return {
      success: true,
      message: 'Credentials configured (no API test available)',
    };
  }

  return {
    success: false,
    message: 'Not configured',
  };
}
