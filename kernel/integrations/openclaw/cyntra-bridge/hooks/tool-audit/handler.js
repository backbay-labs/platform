function isCyntraTool(name) {
  return typeof name === "string" && name.startsWith("cyntra_");
}

function summarize(result) {
  if (!result || typeof result !== "object") return "no result payload";
  if (result.ok === false) {
    return result.reason || result.error || "operation failed";
  }
  if (result.dispatched === true) {
    return `dispatch applied (${result.issue_id ?? "unknown"} -> ${result.status ?? "unknown"})`;
  }
  if (Array.isArray(result.items)) {
    return `${result.items.length} item(s)`;
  }
  if (Array.isArray(result.events)) {
    return `${result.events.length} event(s)`;
  }
  return "ok";
}

const handler = async (event) => {
  if (event?.type !== "tool_result_persist") return;

  const ctx = event?.context?.toolResult;
  const toolName = ctx?.toolName;
  if (!isCyntraTool(toolName)) return;

  if (!Array.isArray(event.messages)) {
    event.messages = [];
  }

  const summary = summarize(ctx?.result);
  event.messages.push(`[cyntra-bridge] ${toolName}: ${summary}`);

  if (
    toolName === "cyntra_dispatch_safe" &&
    ctx?.result &&
    typeof ctx.result === "object" &&
    (ctx.result.denied === true || ctx.result.ok === false)
  ) {
    ctx.error = ctx.error || ctx.result.reason || ctx.result.error || "dispatch denied";
  }
};

export default handler;
