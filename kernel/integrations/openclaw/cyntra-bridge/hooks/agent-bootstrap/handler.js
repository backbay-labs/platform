import {
  resolveBridgeConfig,
  runBridgeAction
} from "../../bridge-client.js";

function summarizeSchedule(schedule) {
  const scheduled = Array.isArray(schedule?.scheduled) ? schedule.scheduled : [];
  const lines = scheduled.slice(0, 8).map((item) => {
    const id = item?.id ?? "unknown";
    const priority = item?.priority ?? "P2";
    const risk = item?.risk ?? "medium";
    return `- ${id} (${priority}, ${risk})`;
  });
  return lines.length > 0 ? lines.join("\n") : "- No scheduled items.";
}

function shouldInjectContext(event) {
  const agentId = String(
    event?.context?.agentId ??
    event?.context?.agent?.id ??
    ""
  ).toLowerCase();
  const sessionKey = String(
    event?.context?.sessionKey ??
    event?.context?.sessionId ??
    ""
  ).toLowerCase();
  return (
    agentId.includes("kernel") ||
    sessionKey.includes("kernel") ||
    agentId.includes("eng-kernel")
  );
}

const handler = async (event) => {
  if (event?.type !== "agent:bootstrap") return;
  if (!shouldInjectContext(event)) return;

  const rawConfig =
    event?.context?.cfg?.plugins?.entries?.["cyntra-bridge"]?.config ?? {};
  const cfg = resolveBridgeConfig(rawConfig);

  let status;
  let schedule;
  try {
    status = runBridgeAction(cfg, "status", {});
    schedule = runBridgeAction(cfg, "schedule", {});
  } catch (error) {
    status = { ok: false, error: String(error) };
    schedule = { ok: false, scheduled: [] };
  }

  const content = [
    "# KERNEL CONTEXT",
    "",
    "This session is kernel-focused. Prefer Cyntra operator tools before speculative edits.",
    "",
    "## Snapshot",
    `- Timestamp: ${new Date().toISOString()}`,
    `- Issues total: ${status?.issues_total ?? "unknown"}`,
    `- Issues open: ${status?.issues_open ?? "unknown"}`,
    `- Issues done: ${status?.issues_done ?? "unknown"}`,
    `- Ready count: ${status?.ready_count ?? schedule?.ready_count ?? "unknown"}`,
    "",
    "## Current Schedule (top)",
    summarizeSchedule(schedule),
    "",
    "## Safe Operating Rules",
    "- Use `cyntra_ready` before proposing dispatch.",
    "- Use `cyntra_dispatch_safe` only with explicit operator approval.",
    "- If dispatch fails due to readiness checks, report blockers and next-step options.",
    "- Keep responses concise and operator-actionable."
  ].join("\n");

  if (Array.isArray(event?.context?.bootstrapFiles)) {
    event.context.bootstrapFiles.push({
      path: "KERNEL_CONTEXT.md",
      content
    });
  }
};

export default handler;
