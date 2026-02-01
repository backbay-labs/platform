import { describe, expect, it } from "bun:test";
import { ForbiddenError } from "../../../core/errors";
import { workspacesRepository } from "../../workspaces/workspaces.repository";
import { projectsRepository } from "../../projects/projects.repository";
import { runsService } from "../runs.service";

describe("runs access control", () => {
  it("rejects access for non-collaborators", async () => {
    const ownerId = "user-owner";
    const otherUserId = "user-other";

    const workspace = await workspacesRepository.createWorkspace({
      name: "Runs Access Workspace",
      owner_id: ownerId,
    });
    const project = await projectsRepository.createProject({
      workspace_id: workspace.id,
      app: "canon",
      name: "Runs Access Project",
    });
    const run = await runsService.createRun({
      project_id: project.id,
      user_id: ownerId,
      agent_id: "canon-draft-v1",
      agent_name: "Canon Draft Agent",
      toolchain: "canon-draft",
      prompt: "Access control test",
      parameters: {},
    });

    await expect(runsService.getRun(run.id, otherUserId)).rejects.toThrow(ForbiddenError);
  });
});
