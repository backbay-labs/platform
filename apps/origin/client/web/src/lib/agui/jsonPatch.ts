import { z } from "zod";
import { sanitizeGliaWorkspaceState, type GliaWorkspaceState } from "@/compat/oos-stubs";

export const MAX_JSON_PATCH_OPS = 50;
export const MAX_JSON_PATCH_BYTES = 50_000;

const SAFE_ROOTS = new Set(["panels", "toasts", "highlights", "meta"]);
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export const JsonPatchOpSchema = z
  .object({
    op: z.enum(["add", "remove", "replace"]),
    path: z.string().min(1).max(600),
    value: z.unknown().optional(),
  })
  .superRefine((value, ctx) => {
    if ((value.op === "add" || value.op === "replace") && value.value === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "value is required for add/replace",
      });
    }
    if (!value.path.startsWith("/")) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "path must start with '/'" });
      return;
    }

    const tokens = value.path.split("/").slice(1);
    if (tokens.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "path cannot be root" });
      return;
    }

    const root = decodePointer(tokens[0]);
    if (!SAFE_ROOTS.has(root)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "unsafe patch root" });
      return;
    }

    for (const token of tokens) {
      const decoded = decodePointer(token);
      if (UNSAFE_KEYS.has(decoded)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "unsafe pointer token" });
        return;
      }
      if (decoded.length > 120) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "pointer token too long" });
        return;
      }
    }

    // Path allowlist (v0): only allow edits to panels/toasts/meta fields.
    // Array operations (v0):
    // - add: /panels/- | /toasts/- | /highlights/-
    // - remove/replace: /panels/<index> | /toasts/<index> | /highlights/<index>
    if (root === "panels" || root === "toasts" || root === "highlights") {
      const idxToken = tokens[1] ? decodePointer(tokens[1]) : null;
      const hasIdx = idxToken != null && idxToken.length > 0;
      if (!hasIdx) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "missing array index" });
        return;
      }

      if (value.op === "add") {
        if (idxToken !== "-") {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "add only allowed with '-' index",
          });
          return;
        }
      } else {
        if (!/^\d+$/.test(idxToken)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "index must be numeric for remove/replace",
          });
          return;
        }
      }

      if (tokens.length !== 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "nested patch paths are not allowed",
        });
      }
      return;
    }

    if (root === "meta") {
      const metaKey = tokens[1] ? decodePointer(tokens[1]) : null;
      if (tokens.length === 1) return;
      if (tokens.length === 2 && (metaKey === "scope" || metaKey === "createdByUserId")) {
        return;
      }
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "unsafe meta path" });
    }
  });

export type JsonPatchOp = z.infer<typeof JsonPatchOpSchema>;

export function sanitizeJsonPatchOps(input: unknown): JsonPatchOp[] | null {
  const parsed = z.array(JsonPatchOpSchema).max(MAX_JSON_PATCH_OPS).safeParse(input);
  if (!parsed.success) return null;

  try {
    const bytes = new TextEncoder().encode(JSON.stringify(parsed.data)).length;
    if (bytes > MAX_JSON_PATCH_BYTES) return null;
  } catch {
    return null;
  }

  return parsed.data;
}

function decodePointer(segment: string): string {
  return segment.replaceAll("~1", "/").replaceAll("~0", "~");
}

function parsePointer(path: string): string[] | null {
  if (!path.startsWith("/")) return null;
  const tokens = path.split("/").slice(1).map(decodePointer);
  return tokens.length > 0 ? tokens : null;
}

function getParentAtPath(
  doc: unknown,
  tokens: string[],
): { parent: any; key: string } | null {
  let current: any = doc;
  for (let i = 0; i < tokens.length - 1; i += 1) {
    const token = tokens[i];
    if (token === "") return null;

    if (Array.isArray(current)) {
      if (token === "-") return null;
      const idx = Number(token);
      if (!Number.isInteger(idx) || idx < 0 || idx >= current.length) return null;
      current = current[idx];
      continue;
    }

    if (current && typeof current === "object") {
      if (!(token in current)) return null;
      current = current[token];
      continue;
    }

    return null;
  }

  const key = tokens[tokens.length - 1];
  return key ? { parent: current, key } : null;
}

function applyOp(doc: any, op: JsonPatchOp): boolean {
  const tokens = parsePointer(op.path);
  if (!tokens) return false;

  const target = getParentAtPath(doc, tokens);
  if (!target) return false;

  const { parent, key } = target;

  if (Array.isArray(parent)) {
    if (key === "-") {
      if (op.op !== "add") return false;
      parent.push(op.value);
      return true;
    }

    const idx = Number(key);
    if (!Number.isInteger(idx) || idx < 0) return false;

    if (op.op === "add") {
      if (idx > parent.length) return false;
      parent.splice(idx, 0, op.value);
      return true;
    }

    if (idx >= parent.length) return false;

    if (op.op === "remove") {
      parent.splice(idx, 1);
      return true;
    }

    parent[idx] = op.value;
    return true;
  }

  if (parent && typeof parent === "object") {
    if (UNSAFE_KEYS.has(key)) return false;

    if (op.op === "remove") {
      delete parent[key];
      return true;
    }

    (parent as Record<string, unknown>)[key] = op.value;
    return true;
  }

  return false;
}

export function applyGliaWorkspacePatch(
  workspace: GliaWorkspaceState,
  ops: JsonPatchOp[],
): GliaWorkspaceState | null {
  const raw = JSON.parse(JSON.stringify(workspace)) as unknown;

  for (const op of ops) {
    const ok = applyOp(raw, op);
    if (!ok) return null;
  }

  return sanitizeGliaWorkspaceState(raw);
}
