import {
  buildToolResponse,
  clampEventsLimit,
  ensureToolAllowed,
  resolveBridgeConfig,
  runBridgeAction
} from "./bridge-client.js";

function boolish(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const lowered = value.trim().toLowerCase();
    return lowered === "1" || lowered === "true" || lowered === "yes" || lowered === "y";
  }
  return false;
}

function splitCommandArgs(raw) {
  const input = String(raw ?? "").trim();
  if (!input) return [];
  const out = [];
  let current = "";
  let quote = null;
  let escape = false;

  for (const char of input) {
    if (escape) {
      current += char;
      escape = false;
      continue;
    }
    if (char === "\\") {
      escape = true;
      continue;
    }
    if (quote) {
      if (char === quote) {
        quote = null;
      } else {
        current += char;
      }
      continue;
    }
    if (char === "\"" || char === "'") {
      quote = char;
      continue;
    }
    if (/\s/.test(char)) {
      if (current) {
        out.push(current);
        current = "";
      }
      continue;
    }
    current += char;
  }

  if (current) out.push(current);
  return out;
}

function parseIntOrNull(value) {
  const n = Number(String(value ?? "").trim());
  if (!Number.isFinite(n)) return null;
  return Math.floor(n);
}

function parseEventsLimit(tokens) {
  let limit = null;
  for (let i = 0; i < tokens.length; i += 1) {
    const token = String(tokens[i] ?? "");
    if (token === "--limit" && i + 1 < tokens.length) {
      limit = parseIntOrNull(tokens[i + 1]);
      i += 1;
      continue;
    }
    if (token.startsWith("--limit=")) {
      limit = parseIntOrNull(token.slice("--limit=".length));
      continue;
    }
    if (!token.startsWith("--")) {
      limit = parseIntOrNull(token);
    }
  }
  return limit;
}

function parseDispatchArgs(tokens) {
  const issueId = String(tokens[0] ?? "").trim();
  let status = "in_progress";
  let approved = false;
  let force = false;
  let reason = null;

  for (let i = 1; i < tokens.length; i += 1) {
    const token = String(tokens[i] ?? "").trim();
    if (!token) continue;

    if (token === "--approve" || token === "approve") {
      approved = true;
      continue;
    }
    if (token === "--force" || token === "force") {
      force = true;
      continue;
    }
    if (token === "--status" && i + 1 < tokens.length) {
      status = String(tokens[i + 1] ?? "in_progress").trim() || "in_progress";
      i += 1;
      continue;
    }
    if (token.startsWith("--status=")) {
      status = token.slice("--status=".length).trim() || "in_progress";
      continue;
    }
    if (token === "--reason" && i + 1 < tokens.length) {
      reason = String(tokens.slice(i + 1).join(" ")).trim() || null;
      break;
    }
    if (token.startsWith("--reason=")) {
      reason = token.slice("--reason=".length).trim() || null;
      continue;
    }
  }

  return { issueId, status, approved, force, reason };
}

function kernelHelpText(cfg) {
  const allowedStatuses = Array.isArray(cfg?.dispatch?.allowedStatuses)
    ? cfg.dispatch.allowedStatuses.join(", ")
    : "in_progress";
  return [
    "Kernel commands:",
    "/kernel status",
    "/kernel ready",
    "/kernel schedule",
    "/kernel events [--limit N]",
    "/kernel dispatch <issue-id> --approve [--status <value>] [--force] [--reason <text>]",
    "",
    `Allowed dispatch statuses: ${allowedStatuses}`,
    "Examples:",
    "/kernel events --limit 10",
    "/kernel dispatch feat-config-diff-tool --approve --reason \"operator approved\""
  ].join("\n");
}

function formatKernelResult(title, payload) {
  return {
    text: `${title}\n${JSON.stringify(payload, null, 2)}`
  };
}

function formatKernelError(error) {
  const message = error instanceof Error ? error.message : String(error);
  return { text: `Kernel command failed: ${message}` };
}

function getPluginConfig(api) {
  return resolveBridgeConfig(
    api?.config?.plugins?.entries?.["cyntra-bridge"]?.config ?? {}
  );
}

function runWithPolicy(api, toolName, action, payload = {}) {
  const cfg = getPluginConfig(api);
  ensureToolAllowed(cfg, toolName);
  return runBridgeAction(cfg, action, payload);
}

function cliPrint(data) {
  const output = `${JSON.stringify(data, null, 2)}\n`;
  try {
    process.stdout.write(output);
  } catch (error) {
    if (error?.code === "EPIPE") {
      process.exit(0);
    }
    throw error;
  }
}

process.stdout.on("error", (error) => {
  if (error?.code === "EPIPE") {
    process.exit(0);
  }
});

export default function cyntraBridgePlugin(api) {
  api.registerCommand({
    name: "kernel",
    description: "Cyntra kernel quick commands (status, ready, schedule, events, dispatch).",
    acceptsArgs: true,
    requireAuth: true,
    handler: async (ctx) => {
      try {
        const cfg = getPluginConfig(api);
        const rawArgs = String(ctx?.args ?? "").trim();
        if (!rawArgs || rawArgs === "?" || rawArgs.toLowerCase() === "help") {
          return { text: kernelHelpText(cfg) };
        }

        const tokens = splitCommandArgs(rawArgs);
        if (tokens.length === 0) {
          return { text: kernelHelpText(cfg) };
        }

        const action = String(tokens.shift() ?? "").trim().toLowerCase();

        if (action === "status") {
          const payload = runWithPolicy(api, "cyntra_status", "status", {});
          return formatKernelResult("Kernel status", payload);
        }

        if (action === "ready") {
          const payload = runWithPolicy(api, "cyntra_ready", "ready", {});
          return formatKernelResult("Kernel ready queue", payload);
        }

        if (action === "schedule") {
          const payload = runWithPolicy(api, "cyntra_schedule", "schedule", {});
          return formatKernelResult("Kernel schedule", payload);
        }

        if (action === "events") {
          ensureToolAllowed(cfg, "cyntra_events");
          const limitParsed = parseEventsLimit(tokens);
          const limit = clampEventsLimit(
            limitParsed ?? 25,
            25,
            cfg.timeouts.eventsLimitMax
          );
          const payload = runBridgeAction(cfg, "events", { limit });
          return formatKernelResult("Kernel events", payload);
        }

        if (action === "dispatch") {
          ensureToolAllowed(cfg, "cyntra_dispatch_safe");
          const parsed = parseDispatchArgs(tokens);
          if (!parsed.issueId) {
            return {
              text: "Usage: /kernel dispatch <issue-id> --approve [--status <value>] [--force] [--reason <text>]"
            };
          }

          if (cfg.dispatch.requireApproval && !parsed.approved) {
            return {
              text: "Dispatch blocked: operator approval required. Re-run with --approve after explicit operator confirmation."
            };
          }

          if (!cfg.dispatch.allowedStatuses.includes(parsed.status)) {
            return {
              text: `Dispatch blocked: status '${parsed.status}' is not allowed (${cfg.dispatch.allowedStatuses.join(", ")})`
            };
          }

          const payload = runBridgeAction(cfg, "dispatch_safe", {
            issue_id: parsed.issueId,
            status: parsed.status,
            force: parsed.force,
            reason: parsed.reason
          });
          return formatKernelResult("Kernel dispatch", payload);
        }

        return {
          text: `Unknown kernel subcommand: ${action}\n\n${kernelHelpText(cfg)}`
        };
      } catch (error) {
        return formatKernelError(error);
      }
    }
  });

  api.registerTool({
    name: "cyntra_status",
    description: "Fetch Cyntra kernel status summary.",
    parameters: {
      type: "object",
      properties: {}
    },
    async execute() {
      try {
        return buildToolResponse(
          runWithPolicy(api, "cyntra_status", "status", {})
        );
      } catch (error) {
        return buildToolResponse({ ok: false, error: String(error) });
      }
    }
  });

  api.registerTool({
    name: "cyntra_ready",
    description: "List Cyntra issues currently ready for execution.",
    parameters: {
      type: "object",
      properties: {}
    },
    async execute() {
      try {
        return buildToolResponse(
          runWithPolicy(api, "cyntra_ready", "ready", {})
        );
      } catch (error) {
        return buildToolResponse({ ok: false, error: String(error) });
      }
    }
  });

  api.registerTool({
    name: "cyntra_schedule",
    description: "Fetch current Cyntra scheduling plan and critical path.",
    parameters: {
      type: "object",
      properties: {}
    },
    async execute() {
      try {
        return buildToolResponse(
          runWithPolicy(api, "cyntra_schedule", "schedule", {})
        );
      } catch (error) {
        return buildToolResponse({ ok: false, error: String(error) });
      }
    }
  });

  api.registerTool({
    name: "cyntra_events",
    description: "Fetch recent Cyntra kernel events.",
    parameters: {
      type: "object",
      properties: {
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 200
        }
      }
    },
    async execute(_id, params) {
      try {
        const cfg = getPluginConfig(api);
        ensureToolAllowed(cfg, "cyntra_events");
        const limit = clampEventsLimit(
          params?.limit,
          25,
          cfg.timeouts.eventsLimitMax
        );
        return buildToolResponse(
          runBridgeAction(cfg, "events", { limit })
        );
      } catch (error) {
        return buildToolResponse({ ok: false, error: String(error) });
      }
    }
  });

  api.registerTool({
    name: "cyntra_dispatch_safe",
    description:
      "Safe Cyntra dispatch helper: requires operator approval and only allows configured status transitions.",
    parameters: {
      type: "object",
      properties: {
        issue_id: {
          type: "string",
          description: "Cyntra issue id"
        },
        status: {
          type: "string",
          default: "in_progress"
        },
        approved: {
          type: "boolean",
          description: "Must be true when dispatch.requireApproval is enabled."
        },
        reason: {
          type: "string"
        },
        force: {
          type: "boolean",
          default: false
        }
      },
      required: ["issue_id"]
    },
    async execute(_id, params) {
      try {
        const cfg = getPluginConfig(api);
        ensureToolAllowed(cfg, "cyntra_dispatch_safe");

        const issueId = String(params?.issue_id ?? "").trim();
        const status = String(params?.status ?? "in_progress").trim();
        const approved = boolish(params?.approved);
        const force = boolish(params?.force);
        const reason = String(params?.reason ?? "").trim() || null;

        if (!issueId) {
          return buildToolResponse({
            ok: false,
            dispatched: false,
            error: "issue_id is required"
          });
        }

        if (
          cfg.dispatch.requireApproval &&
          !approved
        ) {
          return buildToolResponse({
            ok: false,
            dispatched: false,
            denied: true,
            reason: "operator approval required",
            hint: "Set approved=true only after explicit operator confirmation."
          });
        }

        if (!cfg.dispatch.allowedStatuses.includes(status)) {
          return buildToolResponse({
            ok: false,
            dispatched: false,
            denied: true,
            reason: `status '${status}' is not allowed`,
            allowed_statuses: cfg.dispatch.allowedStatuses
          });
        }

        return buildToolResponse(
          runBridgeAction(cfg, "dispatch_safe", {
            issue_id: issueId,
            status,
            force,
            reason
          })
        );
      } catch (error) {
        return buildToolResponse({ ok: false, error: String(error) });
      }
    }
  });

  api.registerCli(({ program }) => {
    const cyntra = program
      .command("cyntra")
      .description("Cyntra kernel operator commands");

    cyntra
      .command("status")
      .description("Show Cyntra kernel status")
      .action(() => {
        cliPrint(runWithPolicy(api, "cyntra_status", "status", {}));
      });

    cyntra
      .command("ready")
      .description("Show ready issues")
      .action(() => {
        cliPrint(runWithPolicy(api, "cyntra_ready", "ready", {}));
      });

    cyntra
      .command("schedule")
      .description("Show current schedule")
      .action(() => {
        cliPrint(runWithPolicy(api, "cyntra_schedule", "schedule", {}));
      });

    cyntra
      .command("events")
      .description("Show recent events")
      .option("--limit <n>", "Number of events to return", "25")
      .action((opts) => {
        const cfg = getPluginConfig(api);
        ensureToolAllowed(cfg, "cyntra_events");
        const limit = clampEventsLimit(
          opts?.limit,
          25,
          cfg.timeouts.eventsLimitMax
        );
        cliPrint(runBridgeAction(cfg, "events", { limit }));
      });

    cyntra
      .command("dispatch <issueId>")
      .description("Safe dispatch helper (operator approval required by default)")
      .option("--status <status>", "Issue status transition", "in_progress")
      .option("--approve", "Confirm operator approval", false)
      .option("--reason <text>", "Optional dispatch reason")
      .option("--force", "Allow transition even if issue is not in ready set", false)
      .action((issueId, opts) => {
        const cfg = getPluginConfig(api);
        ensureToolAllowed(cfg, "cyntra_dispatch_safe");
        const status = String(opts?.status ?? "in_progress");

        if (cfg.dispatch.requireApproval && !boolish(opts?.approve)) {
          throw new Error(
            "dispatch blocked: set --approve after explicit operator approval"
          );
        }
        if (!cfg.dispatch.allowedStatuses.includes(status)) {
          throw new Error(
            `dispatch blocked: status '${status}' not allowed (${cfg.dispatch.allowedStatuses.join(", ")})`
          );
        }

        cliPrint(
          runBridgeAction(cfg, "dispatch_safe", {
            issue_id: String(issueId),
            status,
            reason: opts?.reason ? String(opts.reason) : null,
            force: boolish(opts?.force)
          })
        );
      });
  }, { commands: ["cyntra"] });

}
