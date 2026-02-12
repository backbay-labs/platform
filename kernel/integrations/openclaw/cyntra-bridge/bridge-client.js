import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const PLUGIN_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const DEFAULT_KERNEL_ROOT = path.resolve(PLUGIN_DIR, "../../..");
const DEFAULT_KERNEL_CONFIG_PATH = path.resolve(DEFAULT_KERNEL_ROOT, "../.cyntra/config.yaml");
const DEFAULT_BRIDGE_SCRIPT_PATH = path.resolve(PLUGIN_DIR, "scripts/cyntra_bridge.py");

const DEFAULT_ALLOWED_TOOLS = [
  "cyntra_status",
  "cyntra_ready",
  "cyntra_schedule",
  "cyntra_events",
  "cyntra_dispatch_safe"
];

const DEFAULT_CONFIG = {
  kernelRoot: DEFAULT_KERNEL_ROOT,
  kernelConfigPath: DEFAULT_KERNEL_CONFIG_PATH,
  bridgeScriptPath: DEFAULT_BRIDGE_SCRIPT_PATH,
  pythonCommand: "python3",
  pythonArgs: [],
  mcp: {
    command: "python3",
    args: ["-m", "cyntra.infra.mcp.server"]
  },
  allowedTools: DEFAULT_ALLOWED_TOOLS,
  dispatch: {
    requireApproval: true,
    allowedStatuses: ["in_progress"]
  },
  timeouts: {
    pythonMs: 30000,
    eventsLimitMax: 100
  }
};

function mergeObject(base, incoming) {
  const out = { ...base };
  for (const [key, value] of Object.entries(incoming ?? {})) {
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      base[key] &&
      typeof base[key] === "object" &&
      !Array.isArray(base[key])
    ) {
      out[key] = mergeObject(base[key], value);
      continue;
    }
    out[key] = value;
  }
  return out;
}

function normalizeAllowedStatuses(value) {
  if (!Array.isArray(value)) return ["in_progress"];
  const cleaned = value.map((v) => String(v).trim()).filter(Boolean);
  return cleaned.length > 0 ? cleaned : ["in_progress"];
}

export function resolveBridgeConfig(raw) {
  const merged = mergeObject(DEFAULT_CONFIG, raw ?? {});

  const kernelRoot =
    raw?.kernel?.root ??
    raw?.kernelRoot ??
    merged.kernelRoot ??
    DEFAULT_KERNEL_ROOT;
  const kernelConfigPath =
    raw?.kernel?.configPath ??
    raw?.kernelConfigPath ??
    merged.kernelConfigPath ??
    DEFAULT_KERNEL_CONFIG_PATH;
  const bridgeScriptPath =
    raw?.bridgeScriptPath ??
    merged.bridgeScriptPath ??
    DEFAULT_BRIDGE_SCRIPT_PATH;

  const pythonCommand =
    raw?.runtime?.command ??
    raw?.pythonCommand ??
    raw?.mcp?.command ??
    merged.pythonCommand ??
    "python3";
  const pythonArgs = Array.isArray(raw?.runtime?.args)
    ? raw.runtime.args.map((arg) => String(arg))
    : Array.isArray(raw?.pythonArgs)
      ? raw.pythonArgs.map((arg) => String(arg))
      : Array.isArray(raw?.mcp?.args)
        ? raw.mcp.args.map((arg) => String(arg))
        : Array.isArray(merged.pythonArgs)
          ? merged.pythonArgs.map((arg) => String(arg))
          : [];

  const allowedTools = Array.isArray(merged.allowedTools) && merged.allowedTools.length > 0
    ? merged.allowedTools.map((tool) => String(tool))
    : [...DEFAULT_ALLOWED_TOOLS];

  const timeouts = {
    pythonMs: Number(merged.timeouts?.pythonMs ?? DEFAULT_CONFIG.timeouts.pythonMs),
    eventsLimitMax: Number(
      merged.timeouts?.eventsLimitMax ?? DEFAULT_CONFIG.timeouts.eventsLimitMax
    )
  };

  return {
    ...merged,
    kernelRoot: path.resolve(String(kernelRoot)),
    kernelConfigPath: path.resolve(String(kernelConfigPath)),
    bridgeScriptPath: path.resolve(String(bridgeScriptPath)),
    pythonCommand: String(pythonCommand),
    pythonArgs,
    allowedTools,
    dispatch: {
      requireApproval: Boolean(merged.dispatch?.requireApproval),
      allowedStatuses: normalizeAllowedStatuses(merged.dispatch?.allowedStatuses)
    },
    timeouts
  };
}

export function parseJsonSafe(value) {
  if (!value || !String(value).trim()) return null;
  try {
    return JSON.parse(String(value));
  } catch {
    return null;
  }
}

function parseJsonFromNoise(value) {
  const text = String(value ?? "");
  const direct = parseJsonSafe(text);
  if (direct) return direct;
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  return parseJsonSafe(text.slice(start, end + 1));
}

export function runBridgeAction(config, action, payload = {}) {
  const cfg = resolveBridgeConfig(config);
  const args = [
    ...cfg.pythonArgs,
    cfg.bridgeScriptPath,
    "--action",
    String(action),
    "--kernel-root",
    cfg.kernelRoot,
    "--config-path",
    cfg.kernelConfigPath,
    "--payload-json",
    JSON.stringify(payload ?? {})
  ];

  const result = spawnSync(cfg.pythonCommand, args, {
    encoding: "utf8",
    timeout: cfg.timeouts.pythonMs
  });

  if (result.error) {
    throw new Error(`bridge execution failed: ${result.error.message}`);
  }

  const parsedStdout = parseJsonFromNoise(result.stdout);
  const parsedStderr = parseJsonFromNoise(result.stderr);

  if (result.status !== 0) {
    const stderr = parsedStderr ?? result.stderr?.trim();
    const stdout = parsedStdout ?? result.stdout?.trim();
    const detail = stderr || stdout || "unknown bridge error";
    throw new Error(`bridge failed (${result.status}): ${typeof detail === "string" ? detail : JSON.stringify(detail)}`);
  }

  if (!parsedStdout) {
    throw new Error("bridge returned non-JSON output");
  }

  return parsedStdout;
}

export function buildToolResponse(payload) {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(payload, null, 2)
      }
    ]
  };
}

export function ensureToolAllowed(config, toolName) {
  const cfg = resolveBridgeConfig(config);
  if (!cfg.allowedTools.includes(toolName)) {
    throw new Error(`tool disabled by config: ${toolName}`);
  }
}

export function clampEventsLimit(value, fallback = 25, max = 100) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  if (n < 1) return 1;
  if (n > max) return max;
  return Math.floor(n);
}
