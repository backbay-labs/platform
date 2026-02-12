import { describe, expect, it } from "vitest";

import { sanitizeGliaWorkspaceState } from "@/compat/oos-stubs";

import { applyGliaWorkspacePatch, sanitizeJsonPatchOps } from "./jsonPatch";

describe("agui/jsonPatch", () => {
  it("rejects nested patch paths", () => {
    const ops = sanitizeJsonPatchOps([
      { op: "replace", path: "/panels/0/props/durationSeconds", value: 60 },
    ]);
    expect(ops).toBeNull();
  });

  it("applies an append-only panels patch", () => {
    const base = sanitizeGliaWorkspaceState({
      schemaVersion: 1,
      panels: [],
      toasts: [],
    });
    expect(base).not.toBeNull();
    if (!base) return;

    const ops = sanitizeJsonPatchOps([
      {
        op: "add",
        path: "/panels/-",
        value: {
          id: "focus_timer_1",
          kind: "focus_timer",
          slot: "primary",
          props: { durationSeconds: 60, label: "Test", autoStart: false, mode: "countdown" },
        },
      },
    ]);
    expect(ops).not.toBeNull();
    if (!ops) return;

    const next = applyGliaWorkspacePatch(base, ops);
    expect(next).not.toBeNull();
    expect(next?.panels).toHaveLength(1);
    expect(next?.panels[0]?.kind).toBe("focus_timer");
  });
});

