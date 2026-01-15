/**
 * Kernel Agent Action Parser
 *
 * Parses action tags from assistant responses and executes them.
 */

import type { KernelChatAction, KernelChatActionType, KernelAgentCallbacks } from "./types";

const ACTION_REGEX = /\[ACTION:(\w+)(?::([^\]]+))?\]/g;

export interface ParsedResponse {
  /** Clean text with action tags removed */
  text: string;
  /** Parsed actions from the response */
  actions: KernelChatAction[];
}

/**
 * Parse action tags from an assistant response.
 * Returns the cleaned text and list of parsed actions.
 */
export function parseActionsFromResponse(text: string): ParsedResponse {
  const actions: KernelChatAction[] = [];
  
  // Reset regex state
  ACTION_REGEX.lastIndex = 0;
  
  let match;
  while ((match = ACTION_REGEX.exec(text)) !== null) {
    const actionType = match[1] as KernelChatActionType;
    const actionArg = match[2];

    // Validate action type
    const validTypes: KernelChatActionType[] = [
      "run_once",
      "run_watch",
      "stop",
      "run_issue",
      "restart_issue",
      "select_issue",
    ];

    if (validTypes.includes(actionType)) {
      actions.push({
        type: actionType,
        issueId: actionArg,
        executed: false,
      });
    }
  }

  // Remove action tags from display text
  const cleanText = text.replace(ACTION_REGEX, "").replace(/\s+/g, " ").trim();

  return { text: cleanText, actions };
}

/**
 * Execute a parsed action using the provided callbacks.
 */
export async function executeAction(
  action: KernelChatAction,
  callbacks: KernelAgentCallbacks,
  issues: Array<{ id: string }>
): Promise<void> {
  try {
    switch (action.type) {
      case "run_once":
        await callbacks.onRunOnce();
        break;

      case "run_watch":
        await callbacks.onRunWatch();
        break;

      case "stop":
        await callbacks.onStop();
        break;

      case "run_issue": {
        const issueId = resolveIssueId(action.issueId, issues);
        if (issueId) {
          await callbacks.onRunIssue(issueId);
        } else {
          throw new Error("Issue not found: " + (action.issueId ?? "none"));
        }
        break;
      }

      case "restart_issue": {
        const issueId = resolveIssueId(action.issueId, issues);
        if (issueId) {
          await callbacks.onRestartIssue(issueId);
        } else {
          throw new Error("Issue not found: " + (action.issueId ?? "none"));
        }
        break;
      }

      case "select_issue": {
        const issueId = resolveIssueId(action.issueId, issues);
        if (issueId && callbacks.onSelectIssue) {
          callbacks.onSelectIssue(issueId);
        } else if (!issueId) {
          throw new Error("Issue not found: " + (action.issueId ?? "none"));
        }
        break;
      }
    }

    action.executed = true;
    action.result = "success";
  } catch (err) {
    action.executed = true;
    action.result = "error";
    action.error = err instanceof Error ? err.message : String(err);
  }
}

/**
 * Resolve a partial issue ID to a full issue ID.
 * Matches by prefix (first N characters).
 */
function resolveIssueId(
  partialId: string | undefined,
  issues: Array<{ id: string }>
): string | null {
  if (!partialId) return null;

  const normalized = partialId.trim().toLowerCase();
  
  // Try exact match first
  const exactMatch = issues.find((i) => i.id.toLowerCase() === normalized);
  if (exactMatch) return exactMatch.id;

  // Try prefix match
  const prefixMatch = issues.find((i) =>
    i.id.toLowerCase().startsWith(normalized)
  );
  if (prefixMatch) return prefixMatch.id;

  return null;
}

/**
 * Execute all actions in sequence (with issue resolution).
 */
export async function executeAllActions(
  actions: KernelChatAction[],
  callbacks: KernelAgentCallbacks,
  issues: Array<{ id: string }>
): Promise<void> {
  for (const action of actions) {
    await executeAction(action, callbacks, issues);
  }
}

/**
 * Execute actions without issue resolution.
 * Used when issue IDs are already resolved or not needed.
 */
export async function executeActions(
  actions: KernelChatAction[],
  callbacks: KernelAgentCallbacks
): Promise<void> {
  for (const action of actions) {
    try {
      switch (action.type) {
        case "run_once":
          await callbacks.onRunOnce();
          break;
        case "run_watch":
          await callbacks.onRunWatch();
          break;
        case "stop":
          await callbacks.onStop();
          break;
        case "run_issue":
          if (action.issueId) await callbacks.onRunIssue(action.issueId);
          break;
        case "restart_issue":
          if (action.issueId) await callbacks.onRestartIssue(action.issueId);
          break;
        case "select_issue":
          if (action.issueId && callbacks.onSelectIssue) {
            callbacks.onSelectIssue(action.issueId);
          }
          break;
      }
      action.executed = true;
      action.result = "success";
    } catch (err) {
      action.executed = true;
      action.result = "error";
      action.error = err instanceof Error ? err.message : String(err);
    }
  }
}
