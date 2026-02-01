import { describe, expect, it } from "bun:test";
import { createApp } from "../../../app";
import { workspacesRepository } from "../../workspaces/workspaces.repository";
import { projectsRepository } from "../../projects/projects.repository";
import { runsService } from "../runs.service";

const MEMBRANE_URL = "http://localhost:7331";

function mockMembraneSession(address: string, sessionId: string): Response {
  return new Response(
    JSON.stringify({
      sessionId,
      address,
      chainId: "1",
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      valid: true,
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }
  );
}

describe("Runs SSE", () => {
  it("streams with access_token query auth", async () => {
    const originalFetch = globalThis.fetch;
    const address = "0xabc123";
    const sessionId = "session-123";
    const token = `wallet:${address}:${sessionId}`;
    const userId = `wallet:${address.toLowerCase()}`;

    globalThis.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.url;
      if (url.startsWith(`${MEMBRANE_URL}/controller/session/${sessionId}`)) {
        return mockMembraneSession(address, sessionId);
      }
      return originalFetch(input, init);
    };

    try {
      const workspace = await workspacesRepository.createWorkspace({
        name: "SSE Test Workspace",
        owner_id: userId,
      });
      const project = await projectsRepository.createProject({
        workspace_id: workspace.id,
        app: "canon",
        name: "SSE Project",
      });
      const run = await runsService.createRun({
        project_id: project.id,
        user_id: userId,
        agent_id: "canon-draft-v1",
        agent_name: "Canon Draft Agent",
        toolchain: "canon-draft",
        prompt: "Smoke test",
        parameters: {},
      });

      const app = createApp();
      const url = new URL(`/api/v1/runs/${run.id}/stream`, "http://localhost");
      url.searchParams.set("access_token", token);

      const res = await app.handle(
        new Request(url, {
          headers: { Accept: "text/event-stream" },
        })
      );

      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type") || "").toContain("text/event-stream");

      const reader = res.body?.getReader();
      expect(reader).toBeTruthy();
      const decoder = new TextDecoder();
      const chunk = await reader!.read();
      const text = decoder.decode(chunk.value);
      expect(text).toContain("event: connected");
      expect(text).toContain(`\"run_id\":\"${run.id}\"`);

      runsService.emitRunEvent(run.id, { type: "status", status: "running" });

      const updateText = await Promise.race([
        (async () => {
          let buffer = "";
          for (let i = 0; i < 3; i += 1) {
            const next = await reader!.read();
            if (next.done) break;
            buffer += decoder.decode(next.value);
            if (buffer.includes("event: update")) return buffer;
          }
          return buffer;
        })(),
        new Promise<string>((_, reject) =>
          setTimeout(() => reject(new Error("Timed out waiting for SSE update")), 1000)
        ),
      ]);

      expect(updateText).toContain("event: update");
      expect(updateText).toContain("\"status\":\"running\"");

      await reader!.cancel();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
