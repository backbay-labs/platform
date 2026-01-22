/**
 * Permission escalation hook - manages guard permission requests.
 *
 * When guards detect potentially dangerous operations (file writes outside sandbox,
 * network access, shell commands, etc.), they create permission requests that
 * appear in the UI for user approval.
 *
 * Features:
 * - Pending request queue with real-time updates
 * - Session-level grants/denials (persist for session duration)
 * - Once-only grants/denials (single action)
 * - Pattern matching for resource paths
 */

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { getIPC } from '../ipc';

// =============================================================================
// Types
// =============================================================================

export type PermissionSeverity = 'warning' | 'block' | 'critical';

export type PermissionDecision =
  | 'grant_once'
  | 'grant_session'
  | 'deny_once'
  | 'deny_session';

export interface PermissionRequest {
  /** Unique request ID */
  id: string;
  /** Guard that blocked this action */
  guard_name: string;
  /** Action being attempted (read, write, execute, etc.) */
  action: string;
  /** Resource being accessed (file path, URL, command, etc.) */
  resource: string;
  /** Severity level determines UI treatment */
  severity: PermissionSeverity;
  /** Human-readable description of what's being requested */
  message: string;
  /** ISO timestamp of when request was created */
  timestamp: string;
  /** Additional context for the request */
  context?: Record<string, unknown>;
}

export interface PermissionResponse {
  /** Request ID being responded to */
  request_id: string;
  /** Decision made by user */
  decision: PermissionDecision;
  /** Timestamp of response */
  timestamp: string;
}

interface SessionGrant {
  guard_name: string;
  action: string;
  resource_pattern: string;
  granted_at: string;
}

interface SessionDenial {
  guard_name: string;
  action: string;
  resource_pattern: string;
  denied_at: string;
}

export interface UsePermissionsReturn {
  /** Queue of pending permission requests */
  pendingRequests: PermissionRequest[];
  /** Current request being shown (first in queue) */
  currentRequest: PermissionRequest | null;
  /** Count of pending requests */
  pendingCount: number;
  /** Session-level grants */
  sessionGrants: SessionGrant[];
  /** Session-level denials */
  sessionDenials: SessionDenial[];
  /** Grant permission once for this specific request */
  grantOnce: (requestId: string) => void;
  /** Grant permission for all similar requests this session */
  grantSession: (requestId: string) => void;
  /** Deny permission once for this specific request */
  denyOnce: (requestId: string) => void;
  /** Deny permission for all similar requests this session */
  denySession: (requestId: string) => void;
  /** Dismiss request without responding (same as deny once) */
  dismiss: (requestId: string) => void;
  /** Check if a guard/action/resource combo is granted for session */
  isGranted: (guardName: string, action: string, resource: string) => boolean;
  /** Check if a guard/action/resource combo is denied for session */
  isDenied: (guardName: string, action: string, resource: string) => boolean;
  /** Clear all session grants/denials */
  clearSession: () => void;
  /** Whether the hook is connected to IPC */
  isConnected: boolean;
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Create a resource pattern for session-level matching.
 * Handles directory-level matching (e.g., /path/to/dir/* matches all files in dir)
 */
function createResourcePattern(resource: string): string {
  // For file paths, create a pattern that matches the exact file
  // For directories, this could be extended to match children
  return resource;
}

/**
 * Check if a resource matches a pattern.
 */
function resourceMatchesPattern(resource: string, pattern: string): boolean {
  // Exact match
  if (resource === pattern) return true;

  // Wildcard suffix match (e.g., /path/* matches /path/file.txt)
  if (pattern.endsWith('/*')) {
    const prefix = pattern.slice(0, -1);
    return resource.startsWith(prefix);
  }

  return false;
}

// =============================================================================
// Hook Implementation
// =============================================================================

export function usePermissions(): UsePermissionsReturn {
  const [pendingRequests, setPendingRequests] = useState<PermissionRequest[]>([]);
  const [sessionGrants, setSessionGrants] = useState<SessionGrant[]>([]);
  const [sessionDenials, setSessionDenials] = useState<SessionDenial[]>([]);
  const [isConnected, setIsConnected] = useState(false);

  const ipc = useRef(getIPC());

  // Subscribe to permission requests
  useEffect(() => {
    const handlePermissionRequest = (request: PermissionRequest) => {
      // Check if already granted/denied at session level
      const isSessionGranted = sessionGrants.some(
        (g) =>
          g.guard_name === request.guard_name &&
          g.action === request.action &&
          resourceMatchesPattern(request.resource, g.resource_pattern)
      );

      const isSessionDenied = sessionDenials.some(
        (d) =>
          d.guard_name === request.guard_name &&
          d.action === request.action &&
          resourceMatchesPattern(request.resource, d.resource_pattern)
      );

      if (isSessionGranted) {
        // Auto-approve based on session grant
        ipc.current.send('permission_response', {
          request_id: request.id,
          decision: 'grant_session',
          timestamp: new Date().toISOString(),
        } as PermissionResponse);
        return;
      }

      if (isSessionDenied) {
        // Auto-deny based on session denial
        ipc.current.send('permission_response', {
          request_id: request.id,
          decision: 'deny_session',
          timestamp: new Date().toISOString(),
        } as PermissionResponse);
        return;
      }

      // Add to pending queue
      setPendingRequests((prev) => {
        // Avoid duplicates
        if (prev.some((r) => r.id === request.id)) return prev;
        return [...prev, request];
      });
    };

    ipc.current.on<PermissionRequest>('permission_request', handlePermissionRequest);
    setIsConnected(true);

    return () => {
      ipc.current.off<PermissionRequest>('permission_request', handlePermissionRequest);
      setIsConnected(false);
    };
  }, [sessionGrants, sessionDenials]);

  // Respond to a permission request
  const respond = useCallback(
    (requestId: string, decision: PermissionDecision) => {
      const request = pendingRequests.find((r) => r.id === requestId);
      if (!request) return;

      // Send response to backend
      ipc.current.send('permission_response', {
        request_id: requestId,
        decision,
        timestamp: new Date().toISOString(),
      } as PermissionResponse);

      // Update session-level state if needed
      if (decision === 'grant_session') {
        setSessionGrants((prev) => [
          ...prev,
          {
            guard_name: request.guard_name,
            action: request.action,
            resource_pattern: createResourcePattern(request.resource),
            granted_at: new Date().toISOString(),
          },
        ]);
      } else if (decision === 'deny_session') {
        setSessionDenials((prev) => [
          ...prev,
          {
            guard_name: request.guard_name,
            action: request.action,
            resource_pattern: createResourcePattern(request.resource),
            denied_at: new Date().toISOString(),
          },
        ]);
      }

      // Remove from pending queue
      setPendingRequests((prev) => prev.filter((r) => r.id !== requestId));
    },
    [pendingRequests]
  );

  const grantOnce = useCallback(
    (requestId: string) => respond(requestId, 'grant_once'),
    [respond]
  );

  const grantSession = useCallback(
    (requestId: string) => respond(requestId, 'grant_session'),
    [respond]
  );

  const denyOnce = useCallback(
    (requestId: string) => respond(requestId, 'deny_once'),
    [respond]
  );

  const denySession = useCallback(
    (requestId: string) => respond(requestId, 'deny_session'),
    [respond]
  );

  const dismiss = useCallback(
    (requestId: string) => respond(requestId, 'deny_once'),
    [respond]
  );

  const isGranted = useCallback(
    (guardName: string, action: string, resource: string): boolean => {
      return sessionGrants.some(
        (g) =>
          g.guard_name === guardName &&
          g.action === action &&
          resourceMatchesPattern(resource, g.resource_pattern)
      );
    },
    [sessionGrants]
  );

  const isDenied = useCallback(
    (guardName: string, action: string, resource: string): boolean => {
      return sessionDenials.some(
        (d) =>
          d.guard_name === guardName &&
          d.action === action &&
          resourceMatchesPattern(resource, d.resource_pattern)
      );
    },
    [sessionDenials]
  );

  const clearSession = useCallback(() => {
    setSessionGrants([]);
    setSessionDenials([]);
  }, []);

  const currentRequest = useMemo(
    () => pendingRequests[0] ?? null,
    [pendingRequests]
  );

  return {
    pendingRequests,
    currentRequest,
    pendingCount: pendingRequests.length,
    sessionGrants,
    sessionDenials,
    grantOnce,
    grantSession,
    denyOnce,
    denySession,
    dismiss,
    isGranted,
    isDenied,
    clearSession,
    isConnected,
  };
}

// =============================================================================
// Helper Functions (exported)
// =============================================================================

/**
 * Get color for severity level.
 */
export function getSeverityColor(severity: PermissionSeverity): string {
  switch (severity) {
    case 'warning':
      return '#d4a84b'; // Gold
    case 'block':
      return '#e67e22'; // Orange
    case 'critical':
      return '#e74c3c'; // Red
    default:
      return '#888';
  }
}

/**
 * Get border color for severity level.
 */
export function getSeverityBorderColor(severity: PermissionSeverity): string {
  switch (severity) {
    case 'warning':
      return 'rgba(212, 168, 75, 0.6)';
    case 'block':
      return 'rgba(230, 126, 34, 0.6)';
    case 'critical':
      return 'rgba(231, 76, 60, 0.8)';
    default:
      return 'rgba(136, 136, 136, 0.4)';
  }
}

/**
 * Get background color for severity level.
 */
export function getSeverityBgColor(severity: PermissionSeverity): string {
  switch (severity) {
    case 'warning':
      return 'rgba(212, 168, 75, 0.1)';
    case 'block':
      return 'rgba(230, 126, 34, 0.15)';
    case 'critical':
      return 'rgba(231, 76, 60, 0.2)';
    default:
      return 'rgba(136, 136, 136, 0.1)';
  }
}

/**
 * Format guard name for display.
 */
export function formatGuardName(guardName: string): string {
  // Convert snake_case or kebab-case to Title Case
  return guardName
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Format action for display.
 */
export function formatAction(action: string): string {
  return action
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
