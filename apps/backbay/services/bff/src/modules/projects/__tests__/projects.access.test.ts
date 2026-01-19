import { describe, expect, it } from "bun:test";
import { ForbiddenError } from "../../../core/errors";
import { workspacesRepository } from "../../workspaces/workspaces.repository";
import { projectsRepository } from "../projects.repository";
import { projectsService } from "../projects.service";

describe("projects access control", () => {
  it("rejects access for non-collaborators", async () => {
    const ownerId = "user-owner";
    const otherUserId = "user-other";

    const workspace = await workspacesRepository.createWorkspace({
      name: "Projects Access Workspace",
      owner_id: ownerId,
    });
    const project = await projectsRepository.createProject({
      workspace_id: workspace.id,
      app: "canon",
      name: "Access Control Project",
    });

    await expect(projectsService.getProject(project.id, otherUserId)).rejects.toThrow(ForbiddenError);
  });
});
