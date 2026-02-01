import type { Realm } from "@/features/realm/types";

export interface RclIntent {
  verb: string;
  target?: string;
  args: Record<string, string | number | boolean | string[]>;
  raw: string;
}

export interface IntentPreview {
  intent: RclIntent;
  title: string;
  summary: string;
  detailLines: string[];
  canExecute: boolean;
  error?: string;
  actionLabel: string;
}

function tokenize(input: string): string[] {
  const tokens: string[] = [];
  const re = /"([^"]*)"|(\S+)/g;
  let match: RegExpExecArray | null = null;
  while ((match = re.exec(input))) {
    tokens.push(match[1] ?? match[2]);
  }
  return tokens;
}

function parseValue(value: string): string | number | boolean {
  const lower = value.toLowerCase();
  if (lower === "true") return true;
  if (lower === "false") return false;
  if (!Number.isNaN(Number(value)) && value.trim() !== "") return Number(value);
  return value;
}

export function parseRcl(input: string): RclIntent | null {
  const trimmed = input.trim();
  if (!trimmed.startsWith("/")) return null;

  const tokens = tokenize(trimmed);
  if (tokens.length === 0) return null;

  const verbToken = tokens[0].slice(1);
  if (!verbToken) return null;

  const args: Record<string, string | number | boolean | string[]> = {};
  let target: string | undefined;

  for (const token of tokens.slice(1)) {
    if (token.startsWith("--")) {
      const flag = token.slice(2);
      if (flag) args[flag] = true;
      continue;
    }
    if (token.includes("=")) {
      const [key, ...rest] = token.split("=");
      if (!key) continue;
      const value = rest.join("=");
      args[key] = parseValue(value);
      continue;
    }
    if (token.includes(":")) {
      const [key, ...rest] = token.split(":");
      if (key && rest.length > 0) {
        const value = rest.join(":");
        if (
          [
            "gate",
            "issue",
            "asset",
            "workcell",
            "workcells",
            "run",
            "count",
            "budget",
            "strict",
            "blueprint",
            "artifact",
            "snapshot",
            "name",
            "mode",
            "to",
            "address",
            "target",
          ].includes(key)
        ) {
          args[key] = parseValue(value);
          continue;
        }
      }
    }
    if (!target) {
      target = token;
      continue;
    }
    const existing = args._;
    if (Array.isArray(existing)) {
      existing.push(token);
      args._ = existing;
    } else if (existing !== undefined) {
      args._ = [existing as string, token];
    } else {
      args._ = [token];
    }
  }

  return {
    verb: verbToken.toLowerCase(),
    target,
    args,
    raw: trimmed,
  };
}

interface IntentContext {
  projectRoot?: string | null;
  realm?: Realm | null;
}

function joinIntentTokens(intent: RclIntent, options?: { skipTarget?: string[] }): string | undefined {
  const skip = new Set(options?.skipTarget ?? []);
  const tokens: string[] = [];
  if (intent.target && !skip.has(intent.target)) {
    tokens.push(intent.target);
  }
  const extra = intent.args._;
  if (Array.isArray(extra)) {
    tokens.push(...extra.map((value) => String(value)));
  } else if (extra !== undefined) {
    tokens.push(String(extra));
  }
  if (tokens.length === 0) return undefined;
  return tokens.join(" ").trim();
}

function resolveDispatchCount(intent: RclIntent): number | null {
  const candidate = intent.args.count ?? intent.args.workcells ?? intent.target;
  if (candidate === undefined || candidate === null) return null;
  const value = typeof candidate === "number" ? candidate : Number(candidate);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.floor(value);
}

export function buildIntentPreview(intent: RclIntent, context: IntentContext): IntentPreview {
  const title = `/${intent.verb}`;
  const detailLines: string[] = [];
  let summary = "";
  let canExecute = true;
  let error: string | undefined;
  let actionLabel = "Execute";

  const requiresProject = ["run", "verify", "dispatch"].includes(intent.verb);
  if (requiresProject && !context.projectRoot) {
    canExecute = false;
    error = "No active project selected.";
  }

  switch (intent.verb) {
    case "goto": {
      const target =
        (typeof intent.args.address === "string" ? intent.args.address : undefined) ||
        (typeof intent.args.to === "string" ? intent.args.to : undefined) ||
        joinIntentTokens(intent);
      summary = target ? `Go to ${target}.` : "Go to a destination.";
      actionLabel = "Go";
      if (target) {
        detailLines.push(`Target: ${target}`);
      } else {
        canExecute = false;
        error = "Missing destination. Use /goto <address>.";
      }
      break;
    }
    case "run": {
      const issue = (intent.target?.startsWith("issue:") ? intent.target.slice(6) : undefined) ||
        (typeof intent.args.issue === "string" ? intent.args.issue : undefined);
      summary = issue ? `Run kernel once for issue ${issue}.` : "Run kernel once.";
      actionLabel = "Run";
      if (issue) {
        detailLines.push(`Issue: ${issue}`);
      }
      break;
    }
    case "verify": {
      const asset = (intent.target?.startsWith("asset:") ? intent.target.slice(6) : undefined) ||
        (typeof intent.args.asset === "string" ? intent.args.asset : undefined);
      const gate = typeof intent.args.gate === "string" ? intent.args.gate : undefined;
      summary = "Run a fab gate verification.";
      actionLabel = "Verify";
      if (asset) {
        detailLines.push(`Asset: ${asset}`);
      } else {
        canExecute = false;
        error = "Missing asset path. Use /verify asset:PATH gate:NAME.";
      }
      if (gate) {
        detailLines.push(`Gate: ${gate}`);
      }
      break;
    }
    case "dispatch": {
      const count = resolveDispatchCount(intent);
      summary = count ? `Dispatch ${count} workcell${count === 1 ? "" : "s"}.` : "Dispatch workcells.";
      actionLabel = "Dispatch";
      if (count) {
        detailLines.push(`Workcells: ${count}`);
      } else {
        canExecute = false;
        error = "Missing workcell count. Use /dispatch 3.";
      }
      if (intent.args.budget !== undefined) {
        detailLines.push(`Budget: ${intent.args.budget}`);
      }
      if (intent.args.strict !== undefined) {
        detailLines.push(`Strict: ${intent.args.strict}`);
      }
      if (intent.args.speculate === true) {
        detailLines.push("Speculate: true");
      }
      if (intent.args["dry-run"] === true) {
        detailLines.push("Dry run: true");
      }
      break;
    }
    case "commit": {
      const explicitName =
        (typeof intent.args.name === "string" ? intent.args.name : undefined) ||
        (typeof intent.args.snapshot === "string" ? intent.args.snapshot : undefined);
      const name = explicitName ?? joinIntentTokens(intent, { skipTarget: ["snapshot"] });
      summary = name ? `Crystallize snapshot "${name}".` : "Crystallize current layout into a snapshot.";
      actionLabel = "Commit";
      if (name) {
        detailLines.push(`Snapshot: ${name}`);
      }
      if (!context.realm) {
        canExecute = false;
        error = "No realm loaded.";
      }
      break;
    }
    case "simulate": {
      const gate =
        (typeof intent.args.gate === "string" ? intent.args.gate : undefined) ||
        (typeof intent.target === "string" ? intent.target : undefined);
      summary = `Run systems check for ${gate || "realtime"} gate.`;
      actionLabel = "Simulate";
      if (gate) {
        detailLines.push(`Gate: ${gate}`);
      }
      if (!context.realm) {
        canExecute = false;
        error = "No realm loaded.";
      }
      break;
    }
    case "deploy": {
      const blueprint =
        (typeof intent.args.blueprint === "string" ? intent.args.blueprint : undefined) ||
        joinIntentTokens(intent, { skipTarget: ["blueprint"] });
      const target =
        (typeof intent.args.target === "string" ? intent.args.target : undefined) ||
        "gallery";
      const artifact =
        typeof intent.args.artifact === "string" ? intent.args.artifact : undefined;
      summary = blueprint ? `Deploy blueprint "${blueprint}".` : "Deploy a blueprint.";
      actionLabel = "Deploy";
      if (blueprint) {
        detailLines.push(`Blueprint: ${blueprint}`);
      }
      if (artifact) {
        detailLines.push(`Artifact: ${artifact}`);
      }
      if (target) {
        detailLines.push(`Target: ${target}`);
      }
      break;
    }
    case "teleport": {
      summary = intent.target ? `Teleport to ${intent.target}.` : "Teleport to selection.";
      actionLabel = "Teleport";
      break;
    }
    case "open": {
      summary = intent.target ? `Open ${intent.target}.` : "Open selection.";
      actionLabel = "Open";
      break;
    }
    case "pin": {
      summary = intent.target ? `Pin ${intent.target}.` : "Pin selection.";
      actionLabel = "Pin";
      break;
    }
    default: {
      summary = `Command ${intent.verb}.`;
      canExecute = false;
      if (!error) {
        error = "Unsupported command.";
      }
      break;
    }
  }

  return {
    intent,
    title,
    summary,
    detailLines,
    canExecute,
    error,
    actionLabel,
  };
}
