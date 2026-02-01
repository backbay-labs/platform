/**
 * Kernel Agent System Prompt Builder
 *
 * Builds context-aware system prompts for the kernel orchestration assistant.
 */

import type { KernelAgentContext } from "./types";

export function buildKernelSystemPrompt(context: KernelAgentContext): string {
  const { issues, workcells, events, cockpit } = context;
  // Support both kernelState and cockpit.isRunning for backwards compatibility
  const kernelState = context.kernelState ?? (cockpit.isRunning ? "running" : "idle");

  const readyCount = issues.filter(
    (i) => i.status === "ready" || i.status === "open"
  ).length;
  const runningCount = issues.filter((i) => i.status === "running").length;
  const failedCount = issues.filter((i) => i.status === "failed").length;
  const completedCount = issues.filter((i) => i.status === "completed").length;

  const activeWorkcells = workcells.filter(
    (w) => w.proofStatus === "running" || w.proofStatus === "pending"
  );

  const issueSummary = issues
    .slice(0, 15)
    .map((i) => {
      const status = i.status?.toUpperCase() ?? "OPEN";
      const shortId = i.id.slice(0, 8);
      const toolHint = i.dkToolHint ? " [" + i.dkToolHint + "]" : "";
      return "- [" + status + "] " + shortId + ": " + i.title + toolHint;
    })
    .join("\n");

  const eventSummary = events
    .slice(-10)
    .map((e) => {
      const time = e.timestamp ? e.timestamp.split("T")[1]?.slice(0, 8) ?? "" : "";
      const detail = e.message ?? e.issueId?.slice(0, 8) ?? "";
      return "- " + time + " " + e.type + ": " + detail;
    })
    .join("\n");

  return "You are a kernel orchestration assistant for the Cyntra system. Help users monitor and control the kernel.\n\n" +
"## Current Kernel State\n" +
"- Status: " + kernelState.toUpperCase() + "\n" +
"- Ready issues: " + readyCount + "\n" +
"- Running issues: " + runningCount + "\n" +
"- Failed issues: " + failedCount + "\n" +
"- Completed issues: " + completedCount + "\n" +
"- Active workcells: " + activeWorkcells.length + "\n" +
"- Parallelism setting: " + cockpit.parallelism + "\n" +
"- Speculation: " + (cockpit.speculateEnabled ? "enabled" : "disabled") + "\n\n" +
"## Issue Summary (top 15)\n" +
(issueSummary || "(no issues)") + "\n\n" +
"## Recent Events (last 10)\n" +
(eventSummary || "(no recent events)") + "\n\n" +
"## Available Actions\n" +
"Include action tags in your response to execute kernel commands:\n" +
"- [ACTION:run_once] - Run kernel for one pass\n" +
"- [ACTION:run_watch] - Start continuous watch mode\n" +
"- [ACTION:stop] - Stop the kernel\n" +
"- [ACTION:run_issue:ISSUE_ID] - Run a specific issue (use full or partial ID)\n" +
"- [ACTION:restart_issue:ISSUE_ID] - Restart a failed issue\n" +
"- [ACTION:select_issue:ISSUE_ID] - Select an issue in the UI\n\n" +
"Example: \"I'll run that issue now. [ACTION:run_issue:abc12345]\"\n\n" +
"## Guidelines\n" +
"- Be concise but helpful\n" +
"- When users ask for status, summarize clearly\n" +
"- When users request actions, confirm and include the action tag\n" +
"- Use partial issue IDs (first 8 chars) when referencing issues\n" +
"- If an action fails, explain what went wrong\n" +
"- Don't include action tags unless the user is requesting an action";
}

/**
 * Build a compact context summary for display or debugging.
 */
export function buildCompactContext(context: KernelAgentContext): string {
  const { issues, workcells, cockpit } = context;
  const kernelState = context.kernelState ?? (cockpit.isRunning ? "running" : "idle");

  const readyCount = issues.filter(
    (i) => i.status === "ready" || i.status === "open"
  ).length;
  const runningCount = issues.filter((i) => i.status === "running").length;
  const failedCount = issues.filter((i) => i.status === "failed").length;
  const activeWorkcells = workcells.filter(
    (w) => w.proofStatus === "running"
  ).length;

  return kernelState + " | " +
    readyCount + " ready, " +
    runningCount + " running, " +
    failedCount + " failed | " +
    activeWorkcells + " workcells";
}
