import { describe, expect, it } from "bun:test";
import { createApp } from "../../../app";
import { workspacesRepository } from "../../workspaces/workspaces.repository";
import { projectsRepository } from "../../projects/projects.repository";
import { runsService } from "../runs.service";
import { artifactsService } from "../../artifacts/artifacts.service";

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

describe("Runs output", () => {
  it("returns output artifacts with preview", async () => {
    const originalFetch = globalThis.fetch;
    const address = "0xfeed1234";
    const sessionId = "session-output";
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
        name: "Run Output Workspace",
        owner_id: userId,
      });
      const project = await projectsRepository.createProject({
        workspace_id: workspace.id,
        app: "canon",
        name: "Run Output Project",
      });
      const run = await runsService.createRun({
        project_id: project.id,
        user_id: userId,
        agent_id: "canon-draft-v1",
        agent_name: "Canon Draft Agent",
        toolchain: "canon-draft",
        prompt: "Output preview test",
        parameters: {},
      });

      const preview = "INT. LAB - NIGHT\n\nA beat. Silence.";
      const artifact = await artifactsService.createArtifact({
        project_id: project.id,
        user_id: userId,
        name: "Draft Output",
        type: "script",
        mime_type: "text/markdown",
        storage_uri: "file://draft.md",
        size_bytes: 42,
        sha256: "0xdeadbeef",
        run_id: run.id,
        metadata: { preview },
      });

      const app = createApp();
      const url = new URL(`/api/v1/runs/${run.id}/output`, "http://localhost");
      const res = await app.handle(
        new Request(url, {
          headers: { Authorization: `Bearer ${token}` },
        })
      );

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data.run_id).toBe(run.id);
      expect(json.data.artifacts[0].id).toBe(artifact.id);
      expect(json.data.preview).toContain(preview);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
